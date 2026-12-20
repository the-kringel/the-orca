import { expect, test } from 'claude-code/testing'

import { MAX_ART, STALL_MS, buildStage } from './stage.mjs'
import type { Fact, Score, ScoreTask } from './stage.mjs'

const NOW = Date.parse('2026-12-18T12:00:00Z')
const MIN = 60_000

/** A plan whose first `accepted` tasks the orca accepted. */
const score = (tasks: ScoreTask[], accepted = 0): Score => ({
  title: 'Flow', phase: 'play', isFinished: false, tasks: tasks.map((t, i) => (i < accepted ? { ...t, isAccepted: true } : t)),
})
const task = (title: string, player: ScoreTask['player'] = 'chef', kind: ScoreTask['kind'] = 'subagent', over: Partial<ScoreTask> = {}): ScoreTask => ({ title, player, kind, ...over })
const fact = (id: string, title: string, over: Partial<Fact> = {}): Fact => ({
  id, kind: 'subagent', title, model: 'claude-opus-5-5', effort: 'medium', state: 'playing',
  startedAt: NOW - 5 * MIN, lastActiveAt: NOW - MIN, ...over,
})

test('planned tasks with no worker yet sit greyed in their seats, numbered from 1', () => {
  const s = buildStage({ now: NOW, score: score([task('A', 'racer'), task('B', 'astronaut')]), facts: [] })
  expect(s.rows.map(r => [r.title, r.state, r.cast, r.taskNo])).toEqual([['A', 'planned', 'racer', 1], ['B', 'planned', 'astronaut', 2]])
})

test('a worker whose title matches a task fills that seat instead of adding a row', () => {
  const s = buildStage({ now: NOW, score: score([task('A')]), facts: [fact('a1', 'A')] })
  expect(s.rows.length).toBe(1)
  expect([s.rows[0]?.id, s.rows[0]?.state, s.rows[0]?.taskNo]).toEqual(['a1', 'playing', 1])
})

test('a return round reuses the title: the newer run decides the state, still one row', () => {
  const s = buildStage({
    now: NOW,
    score: score([task('A')]),
    facts: [fact('old', 'A', { state: 'failed', startedAt: NOW - 20 * MIN, endedAt: NOW - 10 * MIN }), fact('new', 'A', { startedAt: NOW - 2 * MIN })],
  })
  expect(s.rows.map(r => [r.id, r.state])).toEqual([['new', 'playing']])
})

test('the creature comes from the model the worker runs on, the plan only fills in when no model is known', () => {
  const s = buildStage({
    now: NOW,
    score: score([task('A', 'chef'), task('B', 'engineer', 'session')]),
    facts: [fact('a', 'A', { effort: 'low' }), fact('b', 'B', { kind: 'session', model: undefined, effort: undefined })],
  })
  expect(s.rows.map(r => [r.title, r.cast])).toEqual([['A', 'racer'], ['B', 'engineer']])
})

test('a worker nobody planned still shows, an Explore agent as a pirate scout', () => {
  const s = buildStage({ now: NOW, score: null, facts: [fact('x', 'Find callers', { type: 'Explore', model: 'claude-haiku-5-5' })] })
  expect(s.rows.map(r => [r.title, r.cast, r.kind])).toEqual([['Find callers', 'pirate', 'subagent']])
})

test('a painter run is Blob Ross', () => {
  const s = buildStage({ now: NOW, score: null, facts: [fact('p', 'Hero art', { kind: 'painter', model: 'gemini-4-hydrogen-low' })] })
  expect(s.rows[0]?.cast).toBe('painter')
})

test('order: waiting, playing, failed, then planned in plan order, then finished newest first', () => {
  const s = buildStage({
    now: NOW,
    score: score([task('P1'), task('P2'), task('Play'), task('Wait')]),
    facts: [
      fact('d1', 'Old done', { state: 'done', endedAt: NOW - 30 * MIN }),
      fact('pl', 'Play'),
      fact('f1', 'New failed', { state: 'failed', endedAt: NOW - MIN }),
      fact('w', 'Wait', { state: 'waiting', waitingFor: 'Bash: git push' }),
    ],
  })
  expect(s.rows.map(r => r.title)).toEqual(['Wait', 'Play', 'New failed', 'P1', 'P2', 'Old done'])
})

test('a playing worker is stalled only after STALL_MS without activity', () => {
  const s = buildStage({
    now: NOW,
    score: null,
    facts: [fact('a', 'Quiet', { lastActiveAt: NOW - STALL_MS - 1 }), fact('b', 'Busy', { lastActiveAt: NOW - STALL_MS + 1000 }), fact('c', 'Asking', { state: 'waiting', lastActiveAt: NOW - 2 * STALL_MS })],
  })
  const stalled = Object.fromEntries(s.rows.map(r => [r.title, r.isStalled]))
  expect(stalled).toEqual({ Quiet: true, Busy: false, Asking: false })
})

test('only the first MAX_ART rows get art, and waiting rows are never the ones that lose it', () => {
  const facts = Array.from({ length: 10 }, (_, i) => fact(`p${i}`, `Play ${i}`))
  facts.push(fact('w1', 'Wait 1', { state: 'waiting' }), fact('w2', 'Wait 2', { state: 'waiting' }))
  const s = buildStage({ now: NOW, score: null, facts })
  expect(s.rows.filter(r => r.hasArt).length).toBe(MAX_ART)
  expect(s.rows.filter(r => r.state === 'waiting').every(r => r.hasArt)).toBe(true)
})

test('depth follows who started whom', () => {
  const s = buildStage({ now: NOW, score: null, facts: [fact('a', 'Parent'), fact('b', 'Child', { parentId: 'a' }), fact('c', 'Grandchild', { parentId: 'b' })] })
  expect(Object.fromEntries(s.rows.map(r => [r.title, r.depth]))).toEqual({ Parent: 0, Child: 1, Grandchild: 2 })
})

test('the bar holds the plan tasks alone, in plan order: helpers and the main session show on the stage, not in the bar', () => {
  const main = fact('main', 'Main session', { kind: 'session', state: 'waiting', waitingFor: 'a question' })
  const s = buildStage({
    now: NOW,
    score: score([task('A'), task('B')]),
    facts: [fact('x', 'Extra', { type: 'Explore' }), fact('y', 'Extra 2', { type: 'Explore' }), fact('b', 'B', { state: 'done', endedAt: NOW }), main],
  })
  expect(s.bar).toEqual([{ state: 'planned', title: 'A' }, { state: 'review', title: 'B' }])
  expect(s.rows.some(r => r.id === 'x') && s.rows.some(r => r.id === 'main')).toBe(true)
  expect([s.counts.accepted, s.counts.total]).toEqual([0, 2])
})

test('with no plan the bar holds the workers, never the main session', () => {
  const main = fact('main', 'Main session', { kind: 'session', state: 'waiting', waitingFor: 'a question' })
  const s = buildStage({ now: NOW, score: null, facts: [fact('a', 'A', { state: 'done', endedAt: NOW }), fact('b', 'B'), main] })
  expect(s.bar.map(b => b.title).sort()).toEqual(['A', 'B'])
})

test('a planned worker that is back waits in review until the orca accepts it', () => {
  const back = fact('a', 'A', { state: 'done', endedAt: NOW })
  const before = buildStage({ now: NOW, score: score([task('A'), task('B')]), facts: [back] })
  expect(before.rows.find(r => r.taskNo === 1)?.state).toBe('review')
  expect([before.counts.review, before.counts.accepted]).toEqual([1, 0])
  expect(before.say).toEqual({ state: 'review', text: 'In review: A', rowId: 'a' })
  const after = buildStage({ now: NOW, score: score([task('A'), task('B')], 1), facts: [back] })
  expect(after.rows.find(r => r.taskNo === 1)?.state).toBe('done')
  expect([after.counts.review, after.counts.accepted]).toEqual([0, 1])
})

test('an unplanned helper that is back is done, not in review', () => {
  const s = buildStage({ now: NOW, score: score([task('A')]), facts: [fact('x', 'Find callers', { type: 'Explore', state: 'done', endedAt: NOW })] })
  expect(s.rows.find(r => r.id === 'x')?.state).toBe('done')
  expect(s.counts.accepted).toBe(0)
})

test('an accepted task with no worker of its own (the orca played it) is done', () => {
  const s = buildStage({ now: NOW, score: score([task('Live check', 'orca')], 1), facts: [] })
  expect(s.rows.map(r => [r.id, r.state, r.cast])).toEqual([['plan:1', 'done', 'orca']])
})

test('a task the orca plays itself leaves the wings: it plays with the orca, never stalls, and beats a failed worker', () => {
  const s = buildStage({
    now: NOW,
    score: score([task('Live check', 'orca', 'subagent', { orcaSince: NOW - 3 * MIN }), task('Take over', 'chef', 'subagent', { orcaSince: NOW - 20 * MIN })]),
    facts: [fact('t', 'Take over', { state: 'failed', endedAt: NOW - 21 * MIN })],
  })
  // Playing rows run oldest first: the takeover began earlier.
  expect(s.rows.map(r => [r.taskNo, r.state, r.cast, r.isStalled])).toEqual([[2, 'playing', 'chef', false], [1, 'playing', 'orca', false]])
  expect(s.rows[1]?.startedAt).toBe(NOW - 3 * MIN)
  expect(s.say.text).toBe('Playing: Take over +1')
})

test('a run that plays again under an accepted title shows live, not done', () => {
  const s = buildStage({ now: NOW, score: score([task('A')], 1), facts: [fact('a2', 'A')] })
  expect([s.rows[0]?.state, s.counts.accepted]).toEqual(['playing', 0])
})

test('a finished flow accepts what came back and says how long it took', () => {
  const flow: Score = { ...score([task('A'), task('B')], 1), isFinished: true, phase: 'close', startedAt: NOW - 65 * MIN, endedAt: NOW }
  const s = buildStage({ now: NOW, score: flow, facts: [fact('b', 'B', { state: 'done', endedAt: NOW - MIN, costUsd: 2.5 })] })
  expect(s.rows.every(r => r.state === 'done')).toBe(true)
  expect(s.say).toEqual({ state: 'done', text: 'Finished in 1h05 · ≈$2.50' })
  expect(s.headline).toBe('Finished in 1h05 · ≈$2.50 · 2 of 2')
})

test('counts: total is the plan\'s tasks, unplanned workers and the main session\'s wait aside; accepted comes from the plan', () => {
  const main = fact('main', 'Main session', { kind: 'session', state: 'waiting', waitingFor: 'a question' })
  const s = buildStage({
    now: NOW,
    score: score([task('A'), task('B'), task('C')], 1),
    facts: [fact('a', 'A', { state: 'done', endedAt: NOW }), fact('x', 'Extra', { type: 'Explore' }), fact('w', 'B', { state: 'waiting' }), main],
  })
  expect(s.counts).toEqual({ playing: 1, waiting: 2, review: 0, done: 1, failed: 0, planned: 1, total: 3, accepted: 1 })
  expect(s.headline).toBe('✋ B needs you +1 · 1 of 3')
})

test('a new plan with no acceptance reads 0 of n, whatever came before', () => {
  const s = buildStage({ now: NOW, score: score([task('A'), task('B'), task('C')]), facts: [] })
  expect([s.counts.accepted, s.counts.total]).toEqual([0, 3])
  expect(s.headline).toBe('Up next: A · 0 of 3')
})

test("with no plan the total counts the workers, not the main session's wait", () => {
  const main = fact('main', 'Main session', { kind: 'session', state: 'waiting', waitingFor: 'a question' })
  const s = buildStage({ now: NOW, score: null, facts: [fact('a', 'A', { state: 'done', endedAt: NOW }), main] })
  expect([s.counts.accepted, s.counts.total]).toEqual([1, 1])
})

test('with no score, accepted counts the finished workers', () => {
  const s = buildStage({ now: NOW, score: null, facts: [fact('a', 'A', { state: 'done', endedAt: NOW }), fact('b', 'B')] })
  expect(s.counts.accepted).toBe(1)
})

test('the sentence leads with whoever needs you, a worker before the main session', () => {
  const main = fact('main', 'Main session', { kind: 'session', state: 'waiting', waitingFor: 'a question' })
  const s = buildStage({ now: NOW, score: score([task('A'), task('Fix login')]), facts: [main, fact('w', 'Fix login', { state: 'waiting' }), fact('a', 'A')] })
  expect(s.say).toEqual({ state: 'waiting', text: '✋ Fix login needs you +1', rowId: 'w' })
  expect(s.headline).toBe('✋ Fix login needs you +1 · 0 of 2')
})

test('then what failed, then what plays, then what is in review', () => {
  const tasks = [task('A'), task('B'), task('C')]
  const failed = buildStage({ now: NOW, score: score(tasks), facts: [fact('a', 'A', { state: 'failed', endedAt: NOW }), fact('b', 'B')] })
  expect(failed.say).toEqual({ state: 'failed', text: '✗ A failed', rowId: 'a' })
  const playing = buildStage({ now: NOW, score: score(tasks), facts: [fact('a', 'A', { state: 'done', endedAt: NOW }), fact('b', 'B'), fact('c', 'C')] })
  expect(playing.say.text).toBe('Playing: B +1')
  const review = buildStage({ now: NOW, score: score(tasks), facts: [fact('a', 'A', { state: 'done', endedAt: NOW })] })
  expect(review.say.text).toBe('In review: A')
})

test('with nothing live it names the next task whose dependencies are all accepted', () => {
  const tasks = [task('A'), task('B', 'chef', 'subagent', { after: [3] }), task('C')]
  const s = buildStage({ now: NOW, score: score(tasks, 1), facts: [] })
  expect(s.say).toEqual({ state: 'planned', text: 'Up next: C' })
  const design = buildStage({ now: NOW, score: { ...score(tasks), phase: 'design' }, facts: [] })
  expect(design.say.text).toBe('Designing before the first task')
})

test('cost adds up every worker', () => {
  const s = buildStage({ now: NOW, score: null, facts: [fact('a', 'A', { costUsd: 1.25 }), fact('b', 'B', { costUsd: 0.5 }), fact('c', 'C')] })
  expect(s.costUsd).toBe(1.75)
})

test("the main session's own wait is the orca's row, first on the stage", () => {
  const main = fact('main', 'Main session', { kind: 'session', model: undefined, effort: undefined, state: 'waiting', waitingFor: 'Bash: git push' })
  const s = buildStage({ now: NOW, score: score([task('A')]), facts: [fact('a1', 'A'), main] })
  expect([s.rows[0]?.id, s.rows[0]?.cast, s.rows[0]?.state]).toEqual(['main', 'orca', 'waiting'])
  expect(s.say.text).toBe('✋ Main session needs you')
})

test('a waiting run keeps the seat over a later run of the same title, and the later run still shows', () => {
  const s = buildStage({
    now: NOW,
    score: score([task('A')]),
    facts: [fact('old', 'A', { state: 'waiting', waitingFor: 'Bash: git push', startedAt: NOW - 9 * MIN }), fact('new', 'A', { startedAt: NOW - 2 * MIN })],
  })
  expect(s.rows.map(r => [r.id, r.state, r.taskNo])).toEqual([['old', 'waiting', 1], ['new', 'playing', undefined]])
  expect(s.headline.startsWith('✋ A needs you')).toBe(true)
})

test('a new flow starts clean: workers that finished before it began leave the stage, live ones stay', () => {
  const flow: Score = { ...score([task('B')]), startedAt: NOW - 3 * MIN }
  const s = buildStage({
    now: NOW,
    score: flow,
    facts: [
      fact('gone', 'Old work', { state: 'done', startedAt: NOW - 20 * MIN, endedAt: NOW - 10 * MIN }),
      fact('still', 'Long run', { startedAt: NOW - 20 * MIN }),
      fact('late', 'Ended in this flow', { state: 'done', startedAt: NOW - 20 * MIN, endedAt: NOW - MIN }),
    ],
  })
  expect(s.rows.map(r => r.id).sort()).toEqual(['late', 'plan:1', 'still'])
})
