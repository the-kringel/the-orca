// The stage model: facts about workers plus the orca's score in, rows, a bar and one sentence out.
// Pure: no engine calls, so every rule here is tested without a session.
//
// One truth for progress: the plan's tasks. A task is accepted when the orca says so, in review
// when its worker is back and not yet accepted, and played by the orca itself (the live check,
// a takeover) when the orca says it is. Helpers nobody planned show on the stage, not in the bar.

import { castOf } from './cast.mjs'

export const STALL_MS = 600_000
export const MAX_ART = 8

/** The stage's order: who needs the person, who plays, what broke, what came back, what is next, what is accepted. */
const RANK = { waiting: 0, playing: 1, failed: 2, review: 3, planned: 4, done: 5 }
const BACK = new Set(['failed', 'review', 'done'])

function castFor(f, planned) {
  if (f.id === 'main') return 'orca'
  if (f.kind === 'painter') return 'painter'
  if (f.model) return castOf({ model: f.model, effort: f.effort, type: f.type })
  return planned ?? castOf({ type: f.type })
}

function depthOf(f, byId) {
  let depth = 0
  for (let p = f.parentId; p && byId.has(p) && depth < 10; p = byId.get(p).parentId) depth++
  return depth
}

function rowOf(f, now, byId, task, taskNo) {
  return {
    id: f.id, kind: f.kind, title: f.title, cast: castFor(f, task?.player), model: f.model, effort: f.effort,
    state: f.state, isStalled: f.state === 'playing' && now - f.lastActiveAt > STALL_MS,
    doing: f.doing, waitingFor: f.waitingFor, startedAt: f.startedAt, endedAt: f.endedAt, costUsd: f.costUsd,
    depth: depthOf(f, byId), branch: f.branch, pr: f.pr, hasArt: false, taskNo,
  }
}

const planRow = (t, n, state, extra = {}) => ({
  id: `plan:${n}`, kind: 'planned', title: t.title, cast: t.player, state, isStalled: false, depth: 0, hasArt: false, taskNo: n, ...extra,
})

/**
 * A planned task's row. Accepted wins, unless its worker plays again; then the orca playing it itself
 * (a takeover outranks a failed worker); then its worker, whose finished run waits in review; else it is still to come.
 * A closed flow accepts what came back.
 */
function taskRow(t, n, f, { now, byId, isFinished }) {
  const row = f ? rowOf(f, now, byId, t, n) : undefined
  // A run that plays again under an accepted title is shown as it is: nothing live is hidden.
  if (t.isAccepted) return row?.state === 'playing' || row?.state === 'waiting' ? row : row ? { ...row, state: 'done', isStalled: false } : planRow(t, n, 'done')
  if (t.orcaSince !== undefined) return planRow(t, n, 'playing', { startedAt: t.orcaSince, cast: t.player })
  if (!row) return planRow(t, n, 'planned')
  if (row.state === 'done') return { ...row, state: isFinished ? 'done' : 'review' }
  return row
}

const more = (list, n = list.length) => (n > 1 ? ` +${n - 1}` : '')

/** What matters now, in one sentence: who needs you, what failed, what plays, what came back, what is next, or the close. */
function sayOf({ rows, tasks, score, costUsd }) {
  const inState = s => rows.filter(r => r.state === s)
  const waiting = inState('waiting')
  if (waiting.length) {
    // The main session's own wait is in front of the person already: the line names a worker first.
    const named = waiting.find(r => r.id !== 'main') ?? waiting[0]
    return { state: 'waiting', text: `✋ ${named.title} needs you${more(waiting)}`, rowId: named.id }
  }
  const failed = inState('failed')
  if (failed.length) return { state: 'failed', text: `✗ ${failed[0].title} failed${more(failed)}`, rowId: failed[0].id }
  const playing = inState('playing')
  if (playing.length) return { state: 'playing', text: `Playing: ${playing[0].title}${more(playing)}`, rowId: playing[0].id }
  const review = inState('review')
  if (review.length) return { state: 'review', text: `In review: ${review[0].title}${more(review)}`, rowId: review[0].id }
  if (score?.isFinished) {
    const took = score.startedAt && score.endedAt ? ` in ${ageOf(score.endedAt - score.startedAt)}` : ''
    return { state: 'done', text: `Finished${took}${costUsd ? ` · ≈$${costUsd.toFixed(2)}` : ''}` }
  }
  const planned = rows.filter(r => r.state === 'planned' && r.taskNo)
  if (planned.length) {
    if (score?.phase === 'design') return { state: 'planned', text: 'Designing before the first task' }
    const isReady = r => (tasks[r.taskNo - 1]?.after ?? []).every(n => tasks[n - 1]?.isAccepted)
    return { state: 'planned', text: `Up next: ${(planned.find(isReady) ?? planned[0]).title}` }
  }
  const done = inState('done').filter(r => r.id !== 'main').length
  return done ? { state: 'done', text: `${done} done` } : { state: 'planned', text: '' }
}

/** `42s`, `7m`, `1h05`. */
export function ageOf(ms) {
  const s = Math.max(0, Math.round(ms / 1000))
  if (s < 60) return `${s}s`
  const m = Math.round(s / 60)
  return m < 60 ? `${m}m` : `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}`
}

export function buildStage({ now, score, facts }) {
  const tasks = score?.tasks ?? []
  const titles = new Set(tasks.map(t => t.title))
  const byId = new Map(facts.map(f => [f.id, f]))
  // A new flow starts clean: workers that finished before it began leave the stage.
  const flowAt = score?.startedAt ?? 0
  facts = facts.filter(f => f.state === 'playing' || f.state === 'waiting' || (f.endedAt ?? f.lastActiveAt) > flowAt)
  // A task's seat: a run that waits on the person first, else the latest run (a return round reuses the title).
  const latest = new Map()
  for (const f of facts) {
    if (!titles.has(f.title)) continue
    const prev = latest.get(f.title)
    const wins = !prev || (prev.state === 'waiting') !== (f.state === 'waiting') ? f.state === 'waiting' || !prev : f.startedAt >= prev.startedAt
    if (wins) latest.set(f.title, f)
  }
  // One worker fills one seat: a second task with the same title waits for a run of its own.
  const seated = new Set()
  const planned = tasks.map((t, i) => {
    let f = latest.get(t.title)
    if (f && seated.has(f.id)) f = undefined
    if (f) seated.add(f.id)
    return taskRow(t, i + 1, f, { now, byId, isFinished: !!score?.isFinished })
  })
  // Unplanned workers, and any other live run of a planned title: nothing live is hidden.
  const extra = facts
    .filter(f => !titles.has(f.title) || (!seated.has(f.id) && (f.state === 'playing' || f.state === 'waiting')))
    .map(f => rowOf(f, now, byId))

  const rows = [...planned, ...extra].sort((a, b) =>
    RANK[a.state] - RANK[b.state] ||
    (a.state === 'planned' ? a.taskNo - b.taskNo : 0) ||
    (BACK.has(a.state) ? (b.endedAt ?? 0) - (a.endedAt ?? 0) : (a.startedAt ?? 0) - (b.startedAt ?? 0)))
  rows.forEach((r, i) => { r.hasArt = i < MAX_ART })

  const count = s => rows.filter(r => r.state === s).length
  // With a plan, progress is the plan's tasks; with none, the workers (never the main session's own wait).
  const workers = rows.filter(r => r.id !== 'main')
  const counts = {
    playing: count('playing'), waiting: count('waiting'), review: count('review'), done: count('done'), failed: count('failed'), planned: count('planned'),
    total: tasks.length || workers.length,
    accepted: tasks.length ? planned.filter(r => r.state === 'done').length : workers.filter(r => r.state === 'done').length,
  }
  const costUsd = facts.reduce((sum, f) => sum + (f.costUsd ?? 0), 0)
  const say = sayOf({ rows, tasks, score, costUsd })
  const tally = counts.total ? `${counts.accepted} of ${counts.total}` : ''

  return {
    rows,
    bar: (tasks.length ? planned : workers).map(r => ({ state: r.state, title: r.title })),
    counts,
    say,
    headline: [say.text, tally].filter(Boolean).join(' · '),
    costUsd,
  }
}
