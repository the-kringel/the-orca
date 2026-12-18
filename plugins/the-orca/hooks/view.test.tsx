import type { On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'

import type { Fact, Score } from './stage.mjs'

const PLUGIN = 'the-orca'
const RING = 'local_014da006-e133-4607-9a12-362cd1d5cd65'
const GATES = 'local_7c1d2e3f-1111-4222-8333-944455556666'
const NOW = Date.parse('2026-12-18T12:00:00Z')
const MIN = 60_000

const PANE = {
  plugin: PLUGIN, component: 'Pane', requestId: 'the-orca-stage',
  props: { title: 'Stage', isFocused: false, bodyColumns: 60, placement: 'dock', scroll: { offset: 0, bodyRows: 40 }, view: {} },
} as const
const BAND = {
  plugin: PLUGIN, component: 'AbovePrompt',
  props: { hasSurvey: false, isCollapsed: false, isWorking: true, maxRows: 10, bodyColumns: 100, scroll: { offset: 0, bodyRows: 10 }, view: {} },
} as const

const fact = (id: string, title: string, over: Partial<Fact> = {}): Fact => ({
  id, kind: 'subagent', title, model: 'claude-opus-5-5', effort: 'medium', state: 'playing',
  startedAt: NOW - 5 * MIN, lastActiveAt: NOW - MIN, ...over,
})

const FACTS: Fact[] = [
  fact('a1', 'Build the parser', { type: 'the-orca:chef', doing: 'Bash: npm test' }),
  fact('a2', 'Stuck one', { lastActiveAt: NOW - 11 * MIN }),
  fact(RING, 'Ring IV balance', { kind: 'session', state: 'waiting', waitingFor: 'an approval or a question in that session', branch: 'claude/r4', pr: 41 }),
  fact(GATES, 'Tune the gates', { kind: 'session', branch: 'claude/gates' }),
  fact('gemini:neon-1', 'Redesign settings', { kind: 'gemini', model: 'gemini-4-neon-high', effort: 'high' }),
  fact('gemini:paint-1', 'Paint the hero', { kind: 'painter', model: 'gemini-3.1-flash-image', effort: undefined, state: 'done', endedAt: NOW - MIN }),
]
const SCORE: Score = {
  title: 'Ship the parser', phase: 'play', accepted: 1, isFinished: false,
  tasks: [{ title: 'Build the parser', player: 'chef', kind: 'subagent' }, { title: 'Write the docs', player: 'racer', kind: 'subagent' }],
}

// The state an earlier poll wrote, read back by the drawings.
const seed = (on: On, values: Record<string, unknown>) => {
  mock.clock(on, { now: NOW })
  on('state.get', async (_$, e, next) => {
    const r = e as unknown as { plugin: string; key: string }
    if (r.plugin === PLUGIN && r.key in values) return { value: { value: values[r.key], version: 1 } } as never
    return next(e)
  })
}
const texts = async (ui: { findAll: (q: { type: string }) => Promise<{ text: string }[]> }) => (await ui.findAll({ type: 'Text' })).map(t => t.text)
const keysOf = async (ui: { findAll: (q: { type: string }) => Promise<{ key: string | undefined }[]> }) =>
  (await ui.findAll({ type: 'Button' })).map(b => b.key ?? '').filter(k => /^(go|open|stop)-/.test(k)).sort()

test('a waiting side session leads the stage with a raised hand and Go there, and the band names it', async ($, on) => {
  seed(on, { score: SCORE, facts: FACTS })
  for (const surface of ['desktop', 'terminal'] as const) {
    const pane = await $.ui.mount({ ...PANE, surface })
    const t = await texts(pane)
    const first = t.findIndex(x => x.startsWith('✋'))
    expect(t[first]).toBe('✋ Ring IV balance')
    expect(first).toBeLessThan(t.findIndex(x => x.includes('Build the parser')))
    expect((await pane.find({ type: 'Button', key: `go-${RING}` }))?.text).toBe('Go there')
    await pane.unmount()

    const band = await $.ui.mount({ ...BAND, surface })
    expect((await band.find({ type: 'Text', text: /^✋ Ring IV balance needs you/ }))).toBeDefined()
    expect((await band.find({ type: 'Button', key: 'stage' }))?.text).toBe('Stage')
    await band.unmount()
  }
})

test('every row says its model, effort and state', async ($, on) => {
  seed(on, { score: SCORE, facts: FACTS })
  const pane = await $.ui.mount({ ...PANE, surface: 'desktop' })
  const t = await texts(pane)
  expect(t.some(x => x.includes('Opus 5.5 · medium') && x.includes('playing'))).toBe(true)
  expect(t.some(x => x.includes('Opus 5.5 · medium') && x.includes('needs you'))).toBe(true)
  expect(t.some(x => x.includes('Neon · high') && x.includes('playing'))).toBe(true)
  // an up-next row names its seat; finished rows wait behind their fold
  expect(t.some(x => x.startsWith('Racer'))).toBe(true)
  await pane.unmount()
})

test('the stage sorts its players under Needs you, Playing, Up next and Done', async ($, on) => {
  seed(on, { score: SCORE, facts: FACTS })
  for (const surface of ['desktop', 'terminal'] as const) {
    const pane = await $.ui.mount({ ...PANE, surface })
    const t = await texts(pane)
    const at = ['Needs you', 'Playing', 'Up next', 'Done'].map(h => t.indexOf(h))
    expect(at.every(i => i >= 0)).toBe(true)
    expect([...at].sort((a, b) => a - b)).toEqual(at)
    expect(t.indexOf('✋ Ring IV balance')).toBeGreaterThan(at[0]!)
    expect(t.indexOf('✋ Ring IV balance')).toBeLessThan(at[1]!)
    expect(t.findIndex(x => x.includes('Write the docs'))).toBeGreaterThan(at[2]!)
    expect(t.some(x => x.includes('✋ 1 needs you'))).toBe(true)
    await pane.unmount()
  }
})

test('finished work folds into one line; Show unfolds it, Hide folds it again', async ($, on) => {
  seed(on, { score: SCORE, facts: FACTS })
  const pane = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect((await texts(pane)).some(x => x.includes('Paint the hero'))).toBe(false)
  expect((await texts(pane)).some(x => x.startsWith('✓ 1 done'))).toBe(true)
  expect((await pane.find({ type: 'Button', key: 'fold-done' }))?.text).toBe('Show')
  await pane.press({ key: 'fold-done' })
  expect((await texts(pane)).some(x => x.includes('Paint the hero'))).toBe(true)
  expect((await texts(pane)).some(x => x.includes('Blob Ross'))).toBe(true)
  expect((await pane.find({ type: 'Button', key: 'fold-done' }))?.text).toBe('Hide')
  await pane.press({ key: 'fold-done' })
  expect((await texts(pane)).some(x => x.includes('Paint the hero'))).toBe(false)
  await pane.unmount()
})

test('the dock draws the live stage with the orca and the players by number; the terminal draws none', async ($, on) => {
  seed(on, { score: SCORE, facts: FACTS })
  const pane = await $.ui.mount({ ...PANE, surface: 'desktop' })
  const scene = (await pane.findAll({ type: 'Svg' })).find(e => String(e.props.alt).startsWith('Stage:'))
  expect(scene).toBeDefined()
  const source = String(scene?.props.source)
  expect(source.includes('class="c-orca')).toBe(true)
  expect(source.includes('data-no="1"')).toBe(true)
  expect(source.includes('data-beam="amber"')).toBe(true)
  expect(String(scene?.props.alt)).toContain('1 needs you')
  await pane.unmount()

  const term = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect(await term.findAll({ type: 'Svg' })).toEqual([])
  await term.unmount()
})

test('the band shows who is on stage as tiny creatures, and its Go there reaches the one who needs you', async ($, on) => {
  seed(on, { score: SCORE, facts: FACTS })
  const mcp: { server: string; tool: string; args: Record<string, unknown> }[] = []
  on('mcp.call', (_$, e) => {
    mcp.push(e as never)
    return { value: { content: [{ type: 'text', text: 'ok' }], isError: false } } as never
  })
  const band = await $.ui.mount({ ...BAND, surface: 'desktop' })
  const strip = (await band.findAll({ type: 'Svg' }))[0]
  expect(String(strip?.props.source).includes('c-detective') || String(strip?.props.source).includes('class="c-')).toBe(true)
  expect(String(strip?.props.alt)).toContain('Ring IV balance needs you')
  expect((await band.find({ type: 'Button', key: 'band-go' }))?.text).toBe('Go there')
  await band.press({ key: 'band-go' })
  await band.unmount()
  expect(mcp[0]).toMatchObject({ server: 'ccd_window', tool: 'open_session_in', args: { session_id: RING } })
})

test('buttons follow the row: none on a plan or a Gemini run, Open and Stop on a playing worker', async ($, on) => {
  seed(on, { score: SCORE, facts: FACTS })
  const pane = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(await keysOf(pane)).toEqual([`go-${RING}`, 'open-a1', 'open-a2', `open-${GATES}`, `stop-${RING}`, 'stop-a1', 'stop-a2', `stop-${GATES}`].sort())
  await pane.unmount()
})

test('a stalled row warns; a session row carries its chip and its PR or branch', async ($, on) => {
  seed(on, { score: SCORE, facts: FACTS })
  const pane = await $.ui.mount({ ...PANE, surface: 'desktop' })
  const t = await texts(pane)
  expect(t).toContain('⚠ Stuck one')
  expect(t.some(x => x.includes('session') && x.includes('PR #41'))).toBe(true)
  expect(t.some(x => x.includes('session') && x.includes('claude/gates'))).toBe(true)
  await pane.unmount()
})

test('a dock shows what each worker does; the widget shows only the headline and who needs you', async ($, on) => {
  seed(on, { score: SCORE, facts: FACTS })
  const dock = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(await texts(dock)).toContain('Bash: npm test')
  await dock.unmount()

  const widget = await $.ui.mount({ ...PANE, surface: 'desktop', props: { ...PANE.props, placement: 'widget' } })
  const t = await texts(widget)
  expect(t.some(x => x.startsWith('✋ Ring IV balance needs you'))).toBe(true)
  expect(t.some(x => x.includes('Build the parser'))).toBe(false)
  await widget.unmount()
})

test("the main session shows one line, its current task and count; Show opens its checklist", async ($, on) => {
  seed(on, { score: SCORE, facts: FACTS, mainTasks: [{ content: 'Read the brief', status: 'completed' }, { content: 'Write the view', status: 'in_progress' }] })
  const pane = await $.ui.mount({ ...PANE, surface: 'desktop' })
  const t = await texts(pane)
  expect(t).toContain('Ship the parser')
  expect(t).toContain('▸ Write the view')
  expect(t).toContain('1/2')
  expect(t).not.toContain('☑ Read the brief')
  await pane.press({ key: 'fold-main' })
  const open = await texts(pane)
  expect(open).toContain('☑ Read the brief')
  expect(open).toContain('▶ Write the view')
  await pane.unmount()
})

test('with nothing playing, waiting or planned the band stays out', async ($, on) => {
  seed(on, { score: null, facts: [fact('a9', 'Old work', { state: 'done', endedAt: NOW - MIN })] })
  // Beneath the plugin, the engine's own band: what the plugin passes on to.
  on('ui.render', ($, e) => {
    const { Box } = $.ui.resolve(e)
    return <Box />
  })
  const band = await $.ui.mount({ ...BAND, surface: 'desktop' })
  expect(await band.find({ type: 'Button', key: 'stage' })).toBeUndefined()
  await band.unmount()
})

test('presses: Go there and Open reach the session or the agent; Stop stops it', async ($, on) => {
  seed(on, { score: SCORE, facts: FACTS })
  const mcp: { server: string; tool: string; args: Record<string, unknown> }[] = []
  const views: unknown[] = []
  const tools: Record<string, unknown>[] = []
  on('mcp.call', (_$, e) => {
    mcp.push(e as never)
    return { value: { content: [{ type: 'text', text: 'ok' }], isError: false } } as never
  })
  on('ui.view', (_$, e) => {
    views.push(e)
    return { value: { isShown: true } } as never
  })
  on('tool.call', (_$, e) => {
    tools.push(e as never)
    return { result: 'stopped' } as never
  })
  const pane = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await pane.press({ key: `go-${RING}` })
  await pane.press({ key: 'open-a1' })
  await pane.press({ key: `stop-${GATES}` })
  await pane.press({ key: 'stop-a2' })
  await pane.unmount()

  expect(mcp[0]).toMatchObject({ server: 'ccd_window', tool: 'open_session_in', args: { session_id: RING } })
  expect(views[0]).toMatchObject({ agentId: 'a1' })
  expect(mcp.some(c => c.server === 'ccd_session_mgmt' && c.tool === 'stop_session' && c.args.session_id === GATES)).toBe(true)
  expect(tools.some(c => c.tool === 'TaskStop' && c.task_id === 'a2')).toBe(true)
})

test("the drawings read the clock the poll writes, so a quiet worker's age and ⚠ move on without new facts", async ($, on) => {
  mock.clock(on, { now: NOW })
  const reads: string[] = []
  on('state.get', async (_$, e, next) => {
    const r = e as unknown as { plugin: string; key: string }
    if (r.plugin !== PLUGIN) return next(e)
    reads.push(r.key)
    const values: Record<string, unknown> = { score: SCORE, facts: FACTS, now: NOW }
    return r.key in values ? ({ value: { value: values[r.key], version: 1 } } as never) : next(e)
  })
  const pane = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await pane.unmount()
  expect(reads).toContain('now')
  reads.length = 0
  const band = await $.ui.mount({ ...BAND, surface: 'desktop' })
  await band.unmount()
  expect(reads).toContain('now')
})

test('a refused Stop says so and takes Stop off that row', async ($, on) => {
  seed(on, { score: SCORE, facts: FACTS })
  const toasts: string[] = []
  on('mcp.call', () => ({ value: { content: [{ type: 'text', text: 'Session not found' }], isError: true } }) as never)
  on('tool.call', () => ({ deny: 'No task found with ID: a2' }) as never)
  on('ui.toast', (_$, e) => {
    toasts.push(String((e as unknown as { text?: string }).text ?? JSON.stringify(e)))
    return { value: {} } as never
  })
  const pane = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await pane.press({ key: `stop-${GATES}` })
  await pane.press({ key: 'stop-a2' })
  await pane.unmount()
  expect(toasts.some(t => t.includes('Stopping'))).toBe(false)
  expect(toasts.some(t => t.includes('Could not stop Tune the gates') && t.includes('Session not found'))).toBe(true)
  expect(toasts.some(t => t.includes('Could not stop Stuck one') && t.includes('No task found'))).toBe(true)

  const again = await $.ui.mount({ ...PANE, surface: 'desktop' })
  const keys = await keysOf(again)
  await again.unmount()
  expect(keys).not.toContain(`stop-${GATES}`)
  expect(keys).not.toContain('stop-a2')
  expect(keys).toContain('open-a2')
})

test("the band's Stage button opens the stage, also when it is already open: it never closes it", async ($, on) => {
  seed(on, { score: SCORE, facts: FACTS })
  const calls: string[] = []
  on('ui.panes', () => ({ value: [{ id: 'the-orca-stage', title: 'Stage' }] }) as never)
  on('ui.open', () => {
    calls.push('open')
    return { value: { isPlaced: true } } as never
  })
  on('ui.close', () => {
    calls.push('close')
    return { value: undefined } as never
  })
  const band = await $.ui.mount({ ...BAND, surface: 'desktop' })
  await band.press({ key: 'stage' })
  await band.unmount()
  expect(calls).toEqual(['open'])
})

test('past 40 rows the sections still count everyone', async ($, on) => {
  const many = [
    ...Array.from({ length: 15 }, (_, i) => fact(`p${i}`, `Play ${i}`)),
    ...Array.from({ length: 35 }, (_, i) => fact(`d${i}`, `Done ${i}`, { state: 'done', endedAt: NOW - i * 1000 })),
  ]
  seed(on, { score: null, facts: many })
  const pane = await $.ui.mount({ ...PANE, surface: 'desktop' })
  const t = await texts(pane)
  expect(t.some(x => x.startsWith('✓ 35 done'))).toBe(true)
  expect(t[t.indexOf('Done') + 1]).toBe('35')
  await pane.unmount()
})

test('before anything plays the orca stands ready on the stage, without the done tick', async ($, on) => {
  seed(on, { score: { ...SCORE, accepted: 0 }, facts: [] })
  const pane = await $.ui.mount({ ...PANE, surface: 'desktop' })
  const scene = (await pane.findAll({ type: 'Svg' })).find(e => String(e.props.alt).startsWith('Stage:'))
  const orca = String(scene?.props.source).match(/<g class="c-orca([^"]*)"([^>]*)>([\s\S]*?)<\/svg>/)
  await pane.unmount()
  expect(orca?.[3]?.includes('data-check')).toBe(false)
  expect(orca?.[2]?.includes('opacity')).toBe(false)
})

test("the band names a worker before the main session's own wait, and its Go there goes to that worker", async ($, on) => {
  const main: Fact = { id: 'main', kind: 'session', title: 'Main session', state: 'waiting', waitingFor: 'Bash', startedAt: NOW - 10 * MIN, lastActiveAt: NOW - 10 * MIN }
  seed(on, { score: SCORE, facts: [main, ...FACTS] })
  const mcp: { args: Record<string, unknown> }[] = []
  on('mcp.call', (_$, e) => {
    mcp.push(e as never)
    return { value: { content: [{ type: 'text', text: 'ok' }], isError: false } } as never
  })
  const band = await $.ui.mount({ ...BAND, surface: 'desktop' })
  expect(await band.find({ type: 'Text', text: /^✋ Ring IV balance needs you \+1/ })).toBeDefined()
  await band.press({ key: 'band-go' })
  await band.unmount()
  expect(mcp[0]?.args.session_id).toBe(RING)
})

test("the scene's words agree in number", async ($, on) => {
  seed(on, { score: SCORE, facts: [...FACTS, fact('a7', 'Second wait', { state: 'waiting', waitingFor: 'Bash' })] })
  const pane = await $.ui.mount({ ...PANE, surface: 'desktop' })
  const scene = (await pane.findAll({ type: 'Svg' })).find(e => String(e.props.alt).startsWith('Stage:'))
  await pane.unmount()
  expect(String(scene?.props.alt)).toContain('2 need you')
})

test('a finished flow takes the band away, even with a planned task that never ran', async ($, on) => {
  seed(on, { score: { ...SCORE, isFinished: true }, facts: [fact('a1', 'Build the parser', { state: 'done', endedAt: NOW - MIN })] })
  on('ui.render', ($, e) => {
    const { Box } = $.ui.resolve(e)
    return <Box />
  })
  const band = await $.ui.mount({ ...BAND, surface: 'desktop' })
  expect(await band.find({ type: 'Button', key: 'stage' })).toBeUndefined()
  await band.unmount()
})
