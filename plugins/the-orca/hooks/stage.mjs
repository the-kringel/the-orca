// The stage model: facts about workers plus the orca's score in, rows and a bar out.
// Pure: no engine calls, so every rule here is tested without a session.

import { castOf } from './cast.mjs'

export const STALL_MS = 600_000
export const MAX_ART = 8

const RANK = { waiting: 0, playing: 1, planned: 2, done: 3, failed: 3 }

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
  const seated = new Set([...latest.values()].map(f => f.id))

  const planned = tasks.map((t, i) => {
    const f = latest.get(t.title)
    return f
      ? rowOf(f, now, byId, t, i + 1)
      : { id: `plan:${i + 1}`, kind: 'planned', title: t.title, cast: t.player, state: 'planned', isStalled: false, depth: 0, hasArt: false, taskNo: i + 1 }
  })
  // Unplanned workers, and any other live run of a planned title: nothing live is hidden.
  const extra = facts
    .filter(f => !titles.has(f.title) || (!seated.has(f.id) && (f.state === 'playing' || f.state === 'waiting')))
    .map(f => rowOf(f, now, byId))

  const rows = [...planned, ...extra].sort((a, b) =>
    RANK[a.state] - RANK[b.state] ||
    (a.state === 'planned' ? a.taskNo - b.taskNo : 0) ||
    (RANK[a.state] === 3 ? (b.endedAt ?? 0) - (a.endedAt ?? 0) : (a.startedAt ?? 0) - (b.startedAt ?? 0)))
  rows.forEach((r, i) => { r.hasArt = i < MAX_ART })

  const count = s => rows.filter(r => r.state === s).length
  const done = count('done')
  // "accepted of total" counts the plan's tasks; with no plan, the workers (never the main session's own wait).
  const total = tasks.length || rows.filter(r => r.id !== 'main').length
  const counts = {
    playing: count('playing'), waiting: count('waiting'), done, failed: count('failed'), planned: count('planned'),
    total, accepted: score ? Math.min(score.accepted, total) : done,
  }

  const waiting = rows.filter(r => r.state === 'waiting')
  const tally = `♪ ${counts.playing} playing · ✓ ${counts.accepted}/${counts.total}`
  // The main session's own wait is in front of the person already: the line names a worker first.
  const named = waiting.find(r => r.id !== 'main') ?? waiting[0]
  const headline = waiting.length
    ? `✋ ${named.title} needs you${waiting.length > 1 ? ` +${waiting.length - 1}` : ''} · ${tally}`
    : tally

  return {
    rows,
    bar: [...planned, ...extra].map(r => ({ state: r.state, title: r.title })),
    counts,
    headline,
    costUsd: facts.reduce((sum, f) => sum + (f.costUsd ?? 0), 0),
  }
}
