import { expect, test } from 'claude-code/testing'

import { MAX_ART, STALL_MS, buildStage } from './stage.mjs'
import type { Fact, Score, ScoreTask } from './stage.mjs'

const NOW = Date.parse('2026-12-18T12:00:00Z')
const MIN = 60_000

const score = (tasks: ScoreTask[], accepted = 0): Score => ({ title: 'Flow', phase: 'play', tasks, accepted, isFinished: false })
const task = (title: string, player: ScoreTask['player'] = 'chef', kind: ScoreTask['kind'] = 'subagent'): ScoreTask => ({ title, player, kind })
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

test('order: waiting first, then playing, then planned in plan order, then finished newest first', () => {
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
  expect(s.rows.map(r => r.title)).toEqual(['Wait', 'Play', 'P1', 'P2', 'New failed', 'Old done'])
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

test('the bar has one segment per planned task in plan order, then one per unplanned worker', () => {
  const s = buildStage({
    now: NOW,
    score: score([task('A'), task('B')]),
    facts: [fact('x', 'Extra'), fact('b', 'B', { state: 'done', endedAt: NOW })],
  })
  expect(s.bar).toEqual([{ state: 'planned', title: 'A' }, { state: 'done', title: 'B' }, { state: 'playing', title: 'Extra' }])
})

test('counts: total is the plan\'s tasks, unplanned workers and the main session\'s wait aside; accepted comes from the score', () => {
  const main = fact('main', 'Main session', { kind: 'session', state: 'waiting', waitingFor: 'a question' })
  const s = buildStage({
    now: NOW,
    score: score([task('A'), task('B'), task('C')], 1),
    facts: [fact('a', 'A', { state: 'done', endedAt: NOW }), fact('x', 'Extra', { type: 'Explore' }), fact('w', 'B', { state: 'waiting' }), main],
  })
  expect(s.counts).toEqual({ playing: 1, waiting: 2, done: 1, failed: 0, planned: 1, total: 3, accepted: 1 })
  expect(s.headline).toBe('✋ B needs you +1 · ♪ 1 playing · ✓ 1/3')
})

test('accepted never reads past the plan: a count above the task list stops at its length', () => {
  const s = buildStage({ now: NOW, score: score([task('A'), task('B')], 5), facts: [] })
  expect([s.counts.accepted, s.counts.total]).toEqual([2, 2])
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

test('the headline leads with whoever needs you', () => {
  const s = buildStage({ now: NOW, score: score([task('A'), task('Fix login')]), facts: [fact('w', 'Fix login', { state: 'waiting' }), fact('a', 'A')] })
  expect(s.headline).toBe('✋ Fix login needs you · ♪ 1 playing · ✓ 0/2')
})

test('the headline counts extra waits and otherwise shows playing and accepted', () => {
  const waiting = buildStage({ now: NOW, score: null, facts: [fact('w1', 'One', { state: 'waiting' }), fact('w2', 'Two', { state: 'waiting' })] })
  expect(waiting.headline).toBe('✋ One needs you +1 · ♪ 0 playing · ✓ 0/2')
  const calm = buildStage({ now: NOW, score: score([task('A'), task('B'), task('C')], 1), facts: [fact('b', 'B'), fact('c', 'C')] })
  expect(calm.headline).toBe('♪ 2 playing · ✓ 1/3')
})

test('cost adds up every worker', () => {
  const s = buildStage({ now: NOW, score: null, facts: [fact('a', 'A', { costUsd: 1.25 }), fact('b', 'B', { costUsd: 0.5 }), fact('c', 'C')] })
  expect(s.costUsd).toBe(1.75)
})

test("the main session's own wait is the orca's row, first on the stage", () => {
  const main = fact('main', 'Main session', { kind: 'session', model: undefined, effort: undefined, state: 'waiting', waitingFor: 'Bash: git push' })
  const s = buildStage({ now: NOW, score: score([task('A')]), facts: [fact('a1', 'A'), main] })
  expect([s.rows[0]?.id, s.rows[0]?.cast, s.rows[0]?.state]).toEqual(['main', 'orca', 'waiting'])
  expect(s.headline.startsWith('✋ Main session needs you')).toBe(true)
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
