import type { On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'

import type { Fact, Score } from './stage.mjs'
import { _internal } from './register'

const PLUGIN = 'the-orca'
const SCORE = 'mcp__the-orca__score'
const HOST = 'local_b9f6dc8a-d0ab-4fdd-a609-846bff1ef252'
const RING = 'local_014da006-e133-4607-9a12-362cd1d5cd65'
const GATES = 'local_7c1d2e3f-1111-4222-8333-944455556666'
const DOCS = 'local_5a5a5a5a-2222-4333-8444-955566667777'
const OLD = 'local_6b6b6b6b-3333-4444-8555-966677778888'
const STRANGER = 'local_00000000-aaaa-4bbb-8ccc-dddddddddddd'
const ENDED = 'local_7d7d7d7d-4444-4555-8666-977788889999'
const NOW = Date.parse('2026-12-18T12:00:00Z')
const MIN = 60_000

type Call = { server: string; tool: string; args: Record<string, unknown> }
type MainTask = { content: string; status: string }

// `own` names the mocks a test registers itself: the harness takes one per event.
// Every state write passes through to the kit's store and is kept here to read back.
const base = (on: On, env: Record<string, string> = {}, own: string[] = []) => {
  const clock = mock.clock(on, { now: NOW })
  mock.env(on, { USERPROFILE: 'C:\\Users\\me', ...env })
  const add = (event: string, hook: (...args: never[]) => unknown) => {
    if (!own.includes(event)) (on as unknown as (e: string, h: unknown) => void)(event, hook)
  }
  const written = new Map<string, unknown>()
  on('state.set', async (_$, e, next) => {
    const w = e as unknown as { plugin: string; key: string; value: unknown }
    if (w.plugin === PLUGIN) written.set(w.key, w.value)
    return next(e)
  })
  add('session.start', async () => ({ cwd: '/repo' }))
  add('session.usage', async () => ({ value: { startedAt: NOW - 60 * MIN, context: { tokens: 1, window: 1_000_000, percent: 0 }, rateLimits: [], cost: { usd: 0 } } }))
  add('ui.open', async () => ({ value: { isPlaced: true } }))
  add('ui.panes', async () => ({ value: [] }))
  add('ui.notify', async () => ({ value: { isSent: true } }))
  add('command.register', async () => ({ value: {} }))
  add('tool.register', async () => ({ value: {} }))
  add('agent.list', async () => ({ value: [] }))
  add('mcp.call', async () => mcpReply('No other sessions found.'))
  add('fs.list', async () => {
    throw new Error('ENOENT')
  })
  add('tool.call', async () => ({ result: 'ok' }))
  add('classic.PermissionRequest', async () => ({}))
  return { clock, state: <T,>(key: string) => written.get(key) as T }
}

const start = ($: Engine) => $.session.start({ source: 'startup', cwd: '/repo', surface: 'desktop', isInteractive: true } as never)
const mcpReply = (value: unknown) => ({ value: { content: [{ type: 'text', text: typeof value === 'string' ? value : JSON.stringify(value) }], isError: false } }) as never
const factOf = (facts: Fact[] | undefined, id: string) => facts?.find(f => f.id === id)

const agentRow = (over: Record<string, unknown>) => ({
  id: 'a1', description: 'Build the parser', type: 'the-orca:chef', status: 'running', kind: 'local_agent', taskStatus: 'running',
  label: 'Build the parser', startTime: NOW, cwd: '/repo', model: 'claude-opus-5-5', effort: 'medium', tokenCount: 0, tokenSamples: [0], hasRow: true,
  ...over,
})

test('the score tool sets the plan, opens the stage and keeps its input in bounds', async ($, on) => {
  const s = base(on, {}, ['ui.open'])
  const opened: string[] = []
  on('ui.open', async (_$, e) => {
    opened.push((e as unknown as { id: string }).id)
    return { value: { isPlaced: true } } as never
  })
  await start($)
  const tasks = Array.from({ length: 205 }, (_, i) => ({ title: i === 0 ? 'x'.repeat(200) : `Task ${i}`, player: i === 1 ? 'sonnet' : 'chef' }))
  tasks[2] = { title: 'Task 2', player: 'neon-high' }
  tasks[3] = { title: 'Task 3', player: 'painter' }
  tasks[4] = { title: 'Task 4', player: 'chef', kind: 'session', after: [1, 2] } as never
  await $.tool.call({ tool: SCORE, title: 'Ship it', tasks } as never)

  const score = s.state<Score>('score')
  expect(score).toMatchObject({ title: 'Ship it', phase: 'plan', isFinished: false })
  expect(score.tasks.some(t => t.isAccepted)).toBe(false)
  expect(score.tasks).toHaveLength(200)
  expect(score.tasks[0]?.title).toHaveLength(120)
  expect(score.tasks[1]).toEqual({ title: 'Task 1', player: 'pirate', kind: 'subagent' })
  expect(score.tasks[2]).toEqual({ title: 'Task 2', player: 'neon-high', kind: 'gemini' })
  expect(score.tasks[3]).toEqual({ title: 'Task 3', player: 'painter', kind: 'painter' })
  expect(score.tasks[4]).toEqual({ title: 'Task 4', player: 'chef', kind: 'session', after: [1, 2] })
  expect(opened).toContain('the-orca-stage')

  // Acceptance is per task and adds up; numbers past the plan are dropped.
  await $.tool.call({ tool: SCORE, accepted: [1, 3] } as never)
  await $.tool.call({ tool: SCORE, accepted: [2, 999] } as never)
  const accepted = s.state<Score>('score').tasks.flatMap((t, i) => (t.isAccepted ? [i + 1] : []))
  expect(accepted).toEqual([1, 2, 3])
  expect(s.state<Score>('score')).toMatchObject({ title: 'Ship it', phase: 'plan', isFinished: false })
  expect(s.state<Score>('score').tasks).toHaveLength(200)

  await $.tool.call({ tool: SCORE, finished: true } as never)
  expect(s.state<Score>('score')).toMatchObject({ isFinished: true, phase: 'close', endedAt: NOW })
})

test('a subagent cannot change the score', async ($, on) => {
  const s = base(on)
  await start($)
  await $.tool.call({ tool: SCORE, title: 'Ship it', tasks: [{ title: 'A', player: 'chef' }] } as never)
  const r = await $.tool.call({ tool: SCORE, title: 'Hijack', agentId: 'a1' } as never)
  expect(JSON.stringify(r)).toContain('ignored')
  expect(s.state<Score>('score').title).toBe('Ship it')
})

const acceptedNos = (score: Score) => score.tasks.flatMap((t, i) => (t.isAccepted ? [i + 1] : []))

test('a new title renames the open flow and keeps what was accepted; a new title with an unrelated plan starts a new flow', () => {
  const plan = [{ title: 'A', player: 'chef' }, { title: 'B', player: 'racer' }]
  const first = _internal.mergeScore(null, { title: 'Freilicht v1', phase: 'play', tasks: plan, accepted: [1] }, NOW).score
  const renamed = _internal.mergeScore(first, { title: 'Fernlicht v1' }, NOW + MIN)
  expect(renamed.isNew).toBe(false)
  expect(renamed.score).toMatchObject({ title: 'Fernlicht v1', phase: 'play', startedAt: NOW })
  expect(renamed.score.tasks.map(t => t.title)).toEqual(['A', 'B'])
  expect(acceptedNos(renamed.score)).toEqual([1])
  const other = _internal.mergeScore(first, { title: 'Something else', tasks: [{ title: 'Z', player: 'chef' }] }, NOW + MIN)
  expect([other.isNew, acceptedNos(other.score), other.score.startedAt]).toEqual([true, [], NOW + MIN])
  const after = _internal.mergeScore({ ...first, isFinished: true }, { title: 'Freilicht v1', tasks: plan }, NOW + MIN)
  expect([after.isNew, after.score.isFinished, acceptedNos(after.score)]).toEqual([true, false, []])
})

test('a new plan keeps acceptance only for the tasks it still holds, wherever they move', () => {
  const first = _internal.mergeScore(null, { title: 'F', tasks: [{ title: 'A', player: 'chef' }, { title: 'B', player: 'chef' }], accepted: [1, 2] }, NOW).score
  const replanned = _internal.mergeScore(first, { tasks: [{ title: 'C', player: 'chef' }, { title: 'B', player: 'chef' }, { title: 'D', player: 'chef' }] }, NOW + MIN)
  expect([replanned.isNew, acceptedNos(replanned.score)]).toEqual([false, [2]])
})

test('the orca marks the tasks it plays itself; accepting one ends its play', () => {
  const first = _internal.mergeScore(null, { title: 'F', tasks: [{ title: 'Build', player: 'chef' }, { title: 'Live check', player: 'orca' }] }, NOW).score
  const playing = _internal.mergeScore(first, { playing: [2] }, NOW + MIN).score
  expect(playing.tasks[1]).toMatchObject({ player: 'orca', orcaSince: NOW + MIN })
  // A later call naming it again keeps the time it began; one that leaves it out stops it.
  expect(_internal.mergeScore(playing, { playing: [2] }, NOW + 5 * MIN).score.tasks[1]?.orcaSince).toBe(NOW + MIN)
  expect(_internal.mergeScore(playing, { playing: [] }, NOW + 5 * MIN).score.tasks[1]?.orcaSince).toBeUndefined()
  const accepted = _internal.mergeScore(playing, { accepted: [2] }, NOW + 6 * MIN).score.tasks[1]
  expect([accepted?.isAccepted, accepted?.orcaSince]).toEqual([true, undefined])
})

test('after finished, only a title or a plan starts a new flow; a stray call keeps the closed one', () => {
  const closed = _internal.mergeScore(_internal.mergeScore(null, { title: 'F', tasks: [{ title: 'A', player: 'chef' }] }, NOW).score, { finished: true }, NOW + MIN).score
  const stray = _internal.mergeScore(closed, { phase: 'close' }, NOW + 2 * MIN)
  expect([stray.isNew, stray.score.title, stray.score.isFinished, stray.score.endedAt]).toEqual([false, 'F', true, NOW + MIN])
  expect(_internal.mergeScore(closed, { finished: true }, NOW + 3 * MIN).score.endedAt).toBe(NOW + MIN)
})

test('a score stored by an older version, with a bare accepted count, reads as accepted tasks', () => {
  const legacy = { title: 'F', phase: 'play', tasks: [{ title: 'A', player: 'chef', kind: 'subagent' }, { title: 'B', player: 'chef', kind: 'subagent' }], accepted: 1, isFinished: false } as unknown as Score
  const next = _internal.mergeScore(legacy, { phase: 'review' }, NOW).score
  expect(acceptedNos(next)).toEqual([1])
  expect('accepted' in next).toBe(false)
  // An older playbook's count still lands on tasks 1 to n.
  expect(acceptedNos(_internal.mergeScore(next, { accepted: 2 }, NOW).score)).toEqual([1, 2])
})

test('the score tool with no fields reads the plan back with each task\'s state', async ($, on) => {
  const s = base(on, {}, ['agent.list'])
  on('agent.list', async () => ({ value: [agentRow({ id: 'a1', description: 'B', status: 'running' })] }) as never)
  await start($)
  const empty = await $.tool.call({ tool: SCORE } as never)
  expect(JSON.stringify(empty)).toContain('No flow yet')
  await $.tool.call({ tool: SCORE, title: 'Ship it', phase: 'play', tasks: [{ title: 'A', player: 'racer' }, { title: 'B', player: 'chef', after: [1] }, { title: 'C', player: 'orca' }], accepted: [1], playing: [3] } as never)
  await s.clock.advance(2000)
  const r = (await $.tool.call({ tool: SCORE } as never)) as { result: string }
  expect(r.result).toBe(
    'Ship it · play · 1 of 3 accepted\n1. A · racer · subagent · accepted\n2. B · chef · subagent · after 1 · playing · worker a1\n3. C · orca · subagent · the orca plays it',
  )
  expect(s.state<Score>('score').title).toBe('Ship it')
})

const sessionsMock = (on: On, rows: () => Record<string, unknown>[], calls: Call[] = []) =>
  on('mcp.call', async (_$, e) => {
    const c = e as unknown as Call
    calls.push(c)
    if (c.tool === 'list_sessions') return mcpReply(rows())
    if (c.tool === 'get_session') return mcpReply({ model: 'claude-opus-5-5', effort: 'medium', createdAt: new Date(NOW).toISOString() })
    return mcpReply('ok')
  })

test("linked side sessions become facts by the app's state; other sessions stay out", async ($, on) => {
  const s = base(on, { CLAUDE_CODE_HOST_SESSION_ID: HOST }, ['mcp.call'])
  const calls: Call[] = []
  sessionsMock(on, () => [
    { sessionId: RING, title: 'Ring IV balance', state: 'needs_input', isRunning: true, startedBy: HOST, branch: 'claude/r4', prNumber: 41 },
    { sessionId: GATES, title: 'Tune the gates', state: 'working', isRunning: true, startedBy: RING },
    { sessionId: DOCS, title: 'Fix the docs', state: 'failed', isRunning: false, startedBy: HOST },
    { sessionId: OLD, title: 'Old work', state: 'idle', isRunning: false, startedBy: HOST },
    // Seen live: the sidebar keeps a finished turn's row marked working; isRunning tells.
    { sessionId: ENDED, title: 'Ask one question', state: 'working', isRunning: false, startedBy: HOST },
    { sessionId: STRANGER, title: 'Someone else', state: 'working', isRunning: true, startedBy: 'local_99999999-aaaa-4bbb-8ccc-dddddddddddd' },
  ], calls)
  await start($)
  await s.clock.advance(2000)

  const facts = s.state<Fact[]>('facts')
  expect(calls.some(c => c.tool === 'list_sessions' && c.args.linked === true)).toBe(true)
  expect(factOf(facts, RING)).toMatchObject({ kind: 'session', title: 'Ring IV balance', state: 'waiting', model: 'claude-opus-5-5', effort: 'medium', branch: 'claude/r4', pr: 41 })
  expect(factOf(facts, GATES)).toMatchObject({ state: 'playing', parentId: RING })
  expect(factOf(facts, DOCS)?.state).toBe('failed')
  expect(factOf(facts, OLD)?.state).toBe('done')
  expect(factOf(facts, ENDED)?.state).toBe('done')
  expect(factOf(facts, STRANGER)).toBeUndefined()
})

test('one wait raises one notification however many polls see it; a new wait raises another', async ($, on) => {
  const s = base(on, { CLAUDE_CODE_HOST_SESSION_ID: HOST }, ['mcp.call', 'ui.notify'])
  let state = 'needs_input'
  sessionsMock(on, () => [{ sessionId: RING, title: 'Ring IV balance', state, isRunning: true, startedBy: HOST }])
  const notes: { text: string; key?: string }[] = []
  on('ui.notify', async (_$, e) => {
    notes.push(e as unknown as { text: string; key?: string })
    return { value: { isSent: true } } as never
  })
  await start($)
  await s.clock.advance(6000)
  expect(notes).toHaveLength(1)
  expect(notes[0]?.text).toContain('Ring IV balance')

  state = 'working'
  await s.clock.advance(2000)
  state = 'needs_input'
  await s.clock.advance(4000)
  expect(notes).toHaveLength(2)
})

test("the engine's agent list sets each subagent's state; its last tool call says what it does", async ($, on) => {
  const s = base(on, {}, ['agent.list'])
  const rows = [
    agentRow({ id: 'a1', status: 'running', cost: { usd: 0.42 } }),
    agentRow({ id: 'a2', description: 'Wait on the build', status: 'waiting' }),
    agentRow({ id: 'a3', description: 'Rename the flag', status: 'completed', model: 'claude-opus-5-5', effort: 'low' }),
    agentRow({ id: 'a4', description: 'Broken one', status: 'failed' }),
    agentRow({ id: 'a5', description: 'Stopped one', status: 'killed' }),
    agentRow({ id: 'a6', description: 'Look around', type: 'Explore', status: 'running', parentId: 'a1' }),
  ]
  on('agent.list', async () => ({ value: rows }) as never)
  await start($)
  await s.clock.advance(1000)
  await $.tool.call({ tool: 'Bash', command: `npm test -- --grep parser ${'x'.repeat(80)}`, agentId: 'a1' } as never)
  await s.clock.advance(1000)

  const facts = s.state<Fact[]>('facts')
  expect(factOf(facts, 'a1')).toMatchObject({ kind: 'subagent', title: 'Build the parser', state: 'playing', model: 'claude-opus-5-5', effort: 'medium', costUsd: 0.42, lastActiveAt: NOW + 1000 })
  expect(factOf(facts, 'a1')?.doing).toBe(`Bash: ${`npm test -- --grep parser ${'x'.repeat(80)}`.slice(0, 60)}`)
  expect(factOf(facts, 'a2')?.state).toBe('playing')
  expect(factOf(facts, 'a3')?.state).toBe('done')
  expect(factOf(facts, 'a4')?.state).toBe('failed')
  expect(factOf(facts, 'a5')?.state).toBe('failed')
  expect(factOf(facts, 'a6')).toMatchObject({ type: 'Explore', parentId: 'a1' })
})

test("a subagent's permission dialog raises its hand until its next tool call", async ($, on) => {
  const s = base(on, {}, ['agent.list'])
  on('agent.list', async () => ({ value: [agentRow({ id: 'a1', status: 'running' })] }) as never)
  await start($)
  await s.clock.advance(2000)
  await $.classic.PermissionRequest({ tool_name: 'Bash', tool_input: { command: 'git push origin main' }, agent_id: 'a1' } as never)
  expect(factOf(s.state<Fact[]>('facts'), 'a1')).toMatchObject({ state: 'waiting', waitingFor: 'Bash: git push origin main' })
  await s.clock.advance(2000)
  expect(factOf(s.state<Fact[]>('facts'), 'a1')?.state).toBe('waiting')

  await $.tool.call({ tool: 'Bash', command: 'git push origin main', agentId: 'a1' } as never)
  expect(factOf(s.state<Fact[]>('facts'), 'a1')?.state).toBe('playing')
  expect(factOf(s.state<Fact[]>('facts'), 'a1')?.waitingFor).toBeUndefined()
})

test('the main session waits on its own dialog until the call returns, and on an open question', async ($, on) => {
  const s = base(on, {}, ['tool.call'])
  let duringQuestion: Fact | undefined
  on('tool.call', async (_$, e) => {
    if ((e as unknown as { tool: string }).tool === 'AskUserQuestion') duringQuestion = factOf(s.state<Fact[]>('facts'), 'main')
    return { result: 'ok' } as never
  })
  await start($)
  await $.classic.PermissionRequest({ tool_name: 'Bash', tool_input: { command: 'git push origin main' } } as never)
  expect(factOf(s.state<Fact[]>('facts'), 'main')).toMatchObject({ state: 'waiting', waitingFor: 'Bash: git push origin main' })
  await $.tool.call({ tool: 'Bash', command: 'git push origin main' } as never)
  expect(factOf(s.state<Fact[]>('facts'), 'main')).toBeUndefined()

  await $.tool.call({ tool: 'AskUserQuestion', questions: [{ question: 'Which cast should I use?' }] } as never)
  expect(duringQuestion).toMatchObject({ state: 'waiting', waitingFor: 'Which cast should I use?' })
  expect(factOf(s.state<Fact[]>('facts'), 'main')).toBeUndefined()
})

test("Gemini status files become facts; a running one that stopped writing fails after 15 minutes", async ($, on) => {
  const s = base(on, {}, ['fs.list', 'fs.read'])
  const files: Record<string, Record<string, unknown>> = {
    'neon-1.json': { id: 'neon-1', type: 'savvy-gemini', provider: 'gemini', description: 'Redesign settings', model: 'gemini-4-neon-high', status: 'running', startedAt: NOW - 5 * MIN, updatedAt: NOW - MIN, stepNote: 'edit_file settings.tsx' },
    'paint-1.json': { id: 'paint-1', provider: 'gemini', type: 'painter', description: 'Paint the hero', model: 'gemini-3.1-flash-image', status: 'done', startedAt: NOW - 9 * MIN, updatedAt: NOW - 8 * MIN, endedAt: NOW - 8 * MIN },
    'crash-1.json': { id: 'crash-1', provider: 'gemini', description: 'Crashed run', model: 'gemini-4-neon-low', status: 'running', startedAt: NOW - 30 * MIN, updatedAt: NOW - 16 * MIN },
    'last-week.json': { id: 'last-week', provider: 'gemini', description: 'Earlier session', model: 'gemini-4-neon-low', status: 'done', startedAt: NOW - 7 * 24 * 60 * MIN, updatedAt: NOW - 7 * 24 * 60 * MIN },
  }
  on('fs.list', async () => ({ value: Object.keys(files).map((name, i) => ({ name, kind: 'file', size: 1, mtimeMs: i + 1, isLink: false })) }) as never)
  on('fs.read', async (_$, e) => ({ value: JSON.stringify(files[String((e as unknown as { path: string }).path).split(/[\\/]/).pop() ?? '']) }) as never)
  await start($)
  await s.clock.advance(2000)

  const facts = s.state<Fact[]>('facts')
  expect(factOf(facts, 'gemini:neon-1')).toMatchObject({ kind: 'gemini', title: 'Redesign settings', model: 'gemini-4-neon-high', effort: 'high', state: 'playing', doing: 'edit_file settings.tsx' })
  expect(factOf(facts, 'gemini:paint-1')).toMatchObject({ kind: 'painter', state: 'done', endedAt: NOW - 8 * MIN })
  expect(factOf(facts, 'gemini:crash-1')?.state).toBe('failed')
  expect(factOf(facts, 'gemini:last-week')).toBeUndefined()
})

test("the main session's task list follows update_plan and TodoWrite", async ($, on) => {
  const s = base(on)
  await start($)
  await $.tool.call({ tool: 'mcp__ccd_turn__update_plan', intro: 'x', scope: 'first_task', items: [{ content: 'Read', status: 'in_progress' }, { content: 'Write', status: 'pending' }] } as never)
  expect(s.state<MainTask[]>('mainTasks')).toEqual([{ content: 'Read', status: 'in_progress' }, { content: 'Write', status: 'pending' }])
  await $.tool.call({ tool: 'mcp__ccd_turn__update_plan', advance: true } as never)
  expect(s.state<MainTask[]>('mainTasks')).toEqual([{ content: 'Read', status: 'completed' }, { content: 'Write', status: 'in_progress' }])
  // A worker's own list is not the main session's.
  await $.tool.call({ tool: 'TodoWrite', todos: [{ content: 'Mine', status: 'pending' }], agentId: 'a1' } as never)
  expect(s.state<MainTask[]>('mainTasks')).toHaveLength(2)
  await $.tool.call({ tool: 'TodoWrite', todos: [{ content: 'Test', status: 'pending', activeForm: 'Testing' }] } as never)
  expect(s.state<MainTask[]>('mainTasks')).toEqual([{ content: 'Test', status: 'pending' }])
})

test('a subagent opens the stage only when autoOpen is "any"', { options: { autoOpen: 'any' } }, async ($, on) => {
  base(on, {}, ['ui.open'])
  const opened: string[] = []
  on('ui.open', async (_$, e) => {
    opened.push((e as unknown as { id: string }).id)
    return { value: { isPlaced: true } } as never
  })
  on('agent.spawn', () => ({ model: 'claude-opus-5-5', agentId: 'a1' }) as never)
  await start($)
  await $.agent.spawn({ tool_use_id: 'tu-a1', prompt: 'p', description: 'Look around', subagentType: 'Explore', provider: 'engine', parentModel: 'claude-opus-5-5', background: true, fork: false } as never)
  expect(opened).toEqual(['the-orca-stage'])
})

test('with the default autoOpen a plain subagent leaves the stage closed', async ($, on) => {
  base(on, {}, ['ui.open'])
  const opened: string[] = []
  on('ui.open', async (_$, e) => {
    opened.push((e as unknown as { id: string }).id)
    return { value: { isPlaced: true } } as never
  })
  on('agent.spawn', () => ({ model: 'claude-opus-5-5', agentId: 'a1' }) as never)
  await start($)
  await $.agent.spawn({ tool_use_id: 'tu-a1', prompt: 'p', description: 'Look around', subagentType: 'Explore', provider: 'engine', parentModel: 'claude-opus-5-5', background: true, fork: false } as never)
  expect(opened).toEqual([])
})

test('a waiting side session past the first 20 of the family still raises its hand', async ($, on) => {
  const s = base(on, { CLAUDE_CODE_HOST_SESSION_ID: HOST }, ['mcp.call'])
  const ids = Array.from({ length: 25 }, (_, i) => `local_0000${String(i).padStart(4, '0')}-aaaa-4bbb-8ccc-dddddddddddd`)
  const rows = ids.map((sessionId, i) => ({ sessionId, title: `Run ${i}`, state: i === 24 ? 'needs_input' : 'idle', isRunning: i === 24, startedBy: HOST }))
  on('mcp.call', async (_$, e) => {
    const c = e as unknown as Call
    // As the app does: most recent first, 20 unless asked for more.
    if (c.tool === 'list_sessions') return mcpReply(rows.slice(0, Number(c.args.limit ?? 20)))
    return mcpReply({ model: 'claude-opus-5-5', effort: 'medium' })
  })
  await start($)
  await s.clock.advance(2000)
  expect(factOf(s.state<Fact[]>('facts'), ids[24] ?? '')?.state).toBe('waiting')
})

test("an access or folder card raises the asker's hand and one notification until the call returns", async ($, on) => {
  const s = base(on, {}, ['agent.list', 'tool.call', 'ui.notify'])
  on('agent.list', async () => ({ value: [agentRow({ id: 'a1', description: 'Account and import screens', status: 'running' })] }) as never)
  const seen: (Fact | undefined)[] = []
  on('tool.call', async (_$, e) => {
    const c = e as unknown as { agentId?: string }
    seen.push(factOf(s.state<Fact[]>('facts'), c.agentId ?? 'main'))
    return { result: 'ok' } as never
  })
  const notes: string[] = []
  on('ui.notify', async (_$, e) => {
    notes.push((e as unknown as { text: string }).text)
    return { value: { isSent: true } } as never
  })
  await start($)
  await s.clock.advance(2000)
  await $.tool.call({ tool: 'mcp__computer-use__request_access', apps: ['Freilicht'], reason: 'check the screen', agentId: 'a1' } as never)
  expect(seen[0]).toMatchObject({ state: 'waiting', waitingFor: 'access to Freilicht' })
  expect(notes).toEqual(['✋ Account and import screens needs you'])
  expect(factOf(s.state<Fact[]>('facts'), 'a1')?.state).toBe('playing')

  await $.tool.call({ tool: 'mcp__ccd_directory__request_directory', path: 'C:\\GitHub\\freilicht' } as never)
  expect(seen[1]).toMatchObject({ id: 'main', state: 'waiting', waitingFor: 'folder access: C:\\GitHub\\freilicht' })
  expect(factOf(s.state<Fact[]>('facts'), 'main')).toBeUndefined()
  expect(notes).toHaveLength(1)

  await $.tool.call({ tool: 'mcp__ccd_session__start_session', initiation: 'own_initiative', title: 'Later' } as never)
  await $.tool.call({ tool: 'Bash', command: 'ls', agentId: 'a1' } as never)
  expect([seen[2], seen[3]?.state]).toEqual([undefined, 'playing'])
})

test("a new flow keeps the last flow's finished workers off the stage, though the engine still lists them", async ($, on) => {
  const s = base(on, {}, ['agent.list'])
  on('agent.list', async () => ({
    value: [agentRow({ id: 'a1', status: 'running' }), agentRow({ id: 'a3', description: 'Rename the flag', status: 'completed', startTime: NOW - 10 * MIN })],
  }) as never)
  await start($)
  await s.clock.advance(2000)
  await $.tool.call({ tool: SCORE, title: 'Flow two', phase: 'play', tasks: [{ title: 'Build the parser', player: 'chef' }] } as never)
  await s.clock.advance(4000)
  const pane = await $.ui.mount({ plugin: PLUGIN, surface: 'desktop', component: 'Pane', requestId: 'the-orca-stage', props: { title: 'Stage', isFocused: false, bodyColumns: 60, placement: 'dock', scroll: { offset: 0, bodyRows: 40 }, view: {} } } as never)
  const t = (await pane.findAll({ type: 'Text' })).map(x => x.text)
  await pane.unmount()
  expect(t.some(x => x.includes('Build the parser'))).toBe(true)
  expect(t.some(x => x.includes('Rename the flag'))).toBe(false)
})

test("the main session's hand goes down when its call ends in an error", async ($, on) => {
  const s = base(on, {}, ['tool.call'])
  on('tool.call', async () => {
    throw new Error('interrupted')
  })
  await start($)
  await $.classic.PermissionRequest({ tool_name: 'Bash', tool_input: { command: 'git push origin main' } } as never)
  expect(factOf(s.state<Fact[]>('facts'), 'main')?.state).toBe('waiting')
  await Promise.resolve($.tool.call({ tool: 'Bash', command: 'git push origin main' } as never)).catch(() => undefined)
  expect(factOf(s.state<Fact[]>('facts'), 'main')).toBeUndefined()
})

test('past 300 facts the oldest finished ones go first, never a live one', () => {
  const done = Array.from({ length: 305 }, (_, i): Fact => ({
    id: `d${i}`, kind: 'subagent', title: `Done ${i}`, state: 'done', startedAt: NOW - 1000 * MIN, endedAt: NOW - (400 - i) * MIN, lastActiveAt: NOW - (400 - i) * MIN,
  }))
  const live: Fact = { id: 'live', kind: 'session', title: 'Old but waiting', state: 'waiting', startedAt: NOW - 2000 * MIN, lastActiveAt: NOW - 2000 * MIN }
  const kept = _internal.capFacts([live, ...done])
  expect(kept.length).toBe(300)
  expect(kept.some(f => f.id === 'live')).toBe(true)
  expect(kept.some(f => f.id === 'd0')).toBe(false)
  expect(kept.some(f => f.id === 'd304')).toBe(true)
})
