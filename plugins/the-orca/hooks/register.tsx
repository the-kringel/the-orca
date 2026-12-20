// the-orca: gathers what every player is doing and keeps it in $.state, for the stage
// pane to draw. It instruments no worker; every fact comes from what
// the engine and the app report by themselves:
//
// - subagents: `$.agent.list()` (model, effort, parent, cost) and their tool calls;
// - side sessions: the desktop app's linked sessions (`state`: needs_input, working, ...);
// - the main session's own waits: its permission dialogs and open questions;
// - Gemini runs: the status files the runners write under .claude/api-workers;
// - the plan: the orca's own `score` tool, the one reported input.
import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Folds, MainTask, Pane } from '../types'
import { creatureSvg, ledgerSvg, sceneSvg } from './art.mjs'
import { CAST } from './cast.mjs'
import type { CastId } from './cast.mjs'
import { buildStage } from './stage.mjs'
import type { Fact, Phase, PlayerState, Row, Score, ScoreTask, Stage, WorkerKind } from './stage.mjs'

const PLUGIN = 'the-orca'
export const PANE = 'the-orca-stage'
const SCORE_TOOL = `mcp__${PLUGIN}__score`
const MAX_TASKS = 200
const MAX_TITLE = 120
const MAX_FACTS = 300
const POLL_MS = 2000
/** A subagent missing from the engine's list this long has ended. */
const GONE_MS = 4000
const GEMINI_DIR = '.claude/api-workers'
const GEMINI_STALE_MS = 15 * 60_000
const PHASES: readonly Phase[] = ['plan', 'design', 'play', 'review', 'close']
const KINDS: readonly WorkerKind[] = ['subagent', 'session', 'gemini', 'painter']

const scoreAtom = atom({ plugin: 'the-orca', key: 'score' } as const, null)
const factsAtom = atom({ plugin: 'the-orca', key: 'facts' } as const, [])
const mainTasksAtom = atom({ plugin: 'the-orca', key: 'mainTasks' } as const, [])
const paneAtom = atom({ plugin: 'the-orca', key: 'pane' } as const, { isOpen: false, isClosedByUser: false })
const nowAtom = atom({ plugin: 'the-orca', key: 'now' } as const, 0)
/** What the person unfolded on the stage: the finished work, the main session's checklist. */
const foldsAtom = atom({ plugin: 'the-orca', key: 'folds' } as const, { isDoneOpen: false, isMainOpen: false } satisfies Folds)

// ---------------------------------------------------------------------------
// Small helpers

const clip = (s: string, max: number): string => (s.length > max ? s.slice(0, Math.max(1, max - 1)) + '…' : s)
const str = (v: unknown): string | undefined => (typeof v === 'string' && v.trim() ? v.trim() : undefined)
const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined)
const effortOf = (v: unknown): string | undefined =>
  typeof v === 'string' ? v.toLowerCase() : typeof v === 'number' ? (v <= 33 ? 'low' : v <= 66 ? 'medium' : 'high') : undefined
const isLive = (f: Fact): boolean => f.state === 'playing' || f.state === 'waiting'
/** A Gemini model id names its effort: gemini-4-neon-high → high. */
const effortOfModel = (model: string | undefined): string | undefined => model?.match(/-(low|medium|high|xhigh)$/)?.[1]

/** Past the limit the oldest finished facts go first; live ones only when nothing else is left. */
const capFacts = (list: Fact[]): Fact[] => {
  if (list.length <= MAX_FACTS) return list
  const drop = new Set(
    list.filter(f => !isLive(f)).sort((a, b) => (a.endedAt ?? a.lastActiveAt) - (b.endedAt ?? b.lastActiveAt)).slice(0, list.length - MAX_FACTS).map(f => f.id),
  )
  return list.filter(f => !drop.has(f.id)).slice(-MAX_FACTS)
}

async function mcpJson($: EngineInterface, server: string, tool: string, args: Record<string, unknown>): Promise<unknown> {
  const r = await $.mcp.call(server, tool, args)
  if (r.isError) return undefined
  const text = r.content.map(b => (b as { text?: string }).text ?? '').join('')
  try {
    return JSON.parse(text)
  } catch {
    return undefined // "No other sessions found." and other plain answers
  }
}

// ---------------------------------------------------------------------------
// The score: the orca's plan

type ScoreInput = { title?: unknown; phase?: unknown; tasks?: unknown; accepted?: unknown; playing?: unknown; finished?: unknown }

const taskOf = (raw: unknown): ScoreTask | undefined => {
  const t = (raw ?? {}) as Record<string, unknown>
  const title = str(t.title)
  if (!title) return undefined
  const player: CastId = typeof t.player === 'string' && t.player in CAST ? (t.player as CastId) : 'pirate'
  const kind: WorkerKind = KINDS.includes(t.kind as WorkerKind)
    ? (t.kind as WorkerKind)
    : player === 'painter' ? 'painter' : player.startsWith('neon-') ? 'gemini' : 'subagent'
  const after = Array.isArray(t.after) ? t.after.filter((n): n is number => Number.isInteger(n) && n > 0).slice(0, 20) : []
  return { title: clip(title, MAX_TITLE), player, kind, ...(after.length ? { after } : {}) }
}

/** Task numbers from 1, as a list; an older playbook's bare count `n` means tasks 1 to n. */
const taskNos = (v: unknown, size: number): Set<number> | undefined => {
  if (Array.isArray(v)) return new Set(v.filter((n): n is number => Number.isInteger(n) && n > 0 && n <= size))
  const n = num(v)
  return n === undefined ? undefined : new Set(Array.from({ length: Math.min(size, Math.max(0, Math.round(n))) }, (_, i) => i + 1))
}

/** A new plan keeps what each task it still holds had: accepted, or played by the orca. */
const carryOver = (prev: ScoreTask[], next: ScoreTask[]): ScoreTask[] => {
  const used = new Set<number>()
  return next.map(t => {
    const i = prev.findIndex((p, j) => !used.has(j) && p.title === t.title)
    if (i < 0) return t
    used.add(i)
    const p = prev[i]!
    return { ...t, ...(p.isAccepted ? { isAccepted: true } : p.orcaSince !== undefined ? { orcaSince: p.orcaSince } : {}) }
  })
}

/** A score stored by v0.3 or earlier kept a bare `accepted` count: it becomes tasks 1 to n. */
const normScore = (s: Score | null): Score | null => {
  const legacy = (s as (Score & { accepted?: unknown }) | null)?.accepted
  if (!s || legacy === undefined) return s
  const { accepted: _, ...rest } = s as Score & { accepted?: unknown }
  const nos = taskNos(legacy, s.tasks.length) ?? new Set<number>()
  return { ...rest, tasks: s.tasks.map((t, i) => (nos.has(i + 1) ? { ...t, isAccepted: true } : t)) }
}

/**
 * After a finished flow a call with a title or a plan starts a new one. In an open flow a new title
 * renames it, keeping what was accepted and who played, unless the same call brings a plan that
 * shares no task with the current one: that is a new flow. Fields left out keep their value.
 * `playing` names every task the orca plays itself now; `accepted` adds to the accepted tasks.
 */
const mergeScore = (stored: Score | null, input: ScoreInput, at = 0): { score: Score; isNew: boolean } => {
  const prev = normScore(stored)
  const title = str(input.title)
  const tasks = Array.isArray(input.tasks) ? input.tasks.slice(0, MAX_TASKS).map(taskOf).filter((t): t is ScoreTask => !!t) : undefined
  const isRenamed = !!prev && title !== undefined && clip(title, MAX_TITLE) !== prev.title
  const isOtherPlan = !!prev && tasks !== undefined && !tasks.some(t => prev.tasks.some(p => p.title === t.title))
  const isNew = !prev || (prev.isFinished && (title !== undefined || tasks !== undefined)) || (isRenamed && isOtherPlan)
  let s: Score = isNew || !prev ? { title: clip(title ?? 'Flow', MAX_TITLE), phase: 'plan', tasks: [], isFinished: false, startedAt: at } : { ...prev }
  if (isRenamed && !isNew && title !== undefined) s = { ...s, title: clip(title, MAX_TITLE) }
  if (PHASES.includes(input.phase as Phase)) s = { ...s, phase: input.phase as Phase }
  if (tasks) s = { ...s, tasks: isNew ? tasks : carryOver(s.tasks, tasks) }
  const playing = taskNos(input.playing, s.tasks.length)
  if (playing) {
    s = {
      ...s,
      tasks: s.tasks.map((t, i) => {
        if (playing.has(i + 1) && !t.isAccepted) return { ...t, orcaSince: t.orcaSince ?? at }
        const { orcaSince: _, ...rest } = t
        return rest
      }),
    }
  }
  const accepted = taskNos(input.accepted, s.tasks.length)
  if (accepted?.size) {
    s = {
      ...s,
      tasks: s.tasks.map((t, i) => {
        if (!accepted.has(i + 1)) return t
        const { orcaSince: _, ...rest } = t
        return { ...rest, isAccepted: true }
      }),
    }
  }
  if (input.finished === true) s = { ...s, isFinished: true, phase: 'close', endedAt: prev?.isFinished && !isNew ? (prev.endedAt ?? at) : at }
  return { score: s, isNew }
}

const SCORE_FIELDS = ['title', 'phase', 'tasks', 'accepted', 'playing', 'finished'] as const

const acceptedOf = (score: Score): string => `${score.tasks.filter(t => t.isAccepted).length} of ${score.tasks.length} accepted`

/** The score as the orca reads it back: the headline, then one line per task with its seat, its worker and its state on the stage. */
const scoreText = (score: Score | null, stage?: Stage): string => {
  if (!score) return 'No flow yet: call score with title, phase and tasks.'
  const head = `${score.title} · ${score.isFinished ? 'finished' : score.phase} · ${acceptedOf(score)}`
  const lines = score.tasks.map((t, i) => {
    const row = stage?.rows.find(r => r.taskNo === i + 1)
    const state = t.isAccepted ? 'accepted' : t.orcaSince !== undefined ? 'the orca plays it' : row ? STATE_WORD[row.state] : 'planned'
    return [`${i + 1}. ${t.title}`, t.player, t.kind, t.after?.length ? `after ${t.after.join(', ')}` : undefined, state, row && row.kind !== 'planned' ? `worker ${row.id}` : undefined]
      .filter(Boolean)
      .join(' · ')
  })
  return [head, ...lines].join('\n')
}

// ---------------------------------------------------------------------------
// The stage pane: opened here, drawn in view.tsx

async function openPane($: EngineInterface): Promise<void> {
  await update($, paneAtom, p => ({ ...p, isOpen: true }))
  await $.ui.open({ id: PANE, title: 'Stage' }).catch(() => undefined)
}

async function togglePane($: EngineInterface): Promise<boolean> {
  const isOpen = (await $.ui.panes().catch(() => [])).some(p => p.id === PANE)
  if (isOpen) {
    await update($, paneAtom, () => ({ isOpen: false, isClosedByUser: true }))
    await $.ui.close({ id: PANE }).catch(() => undefined)
    return false
  }
  await update($, paneAtom, () => ({ isOpen: true, isClosedByUser: false }))
  await $.ui.open({ id: PANE, title: 'Stage' }).catch(() => undefined)
  return true
}

let autoOpen: 'flow' | 'any' = 'flow'

// ---------------------------------------------------------------------------
// What each worker is doing, kept outside the state: the poll copies it in.

/** The harness's own bookkeeping says nothing about the work. */
const QUIET_TOOLS = /^(ToolSearch|TodoWrite|TaskUpdate|TaskCreate|TaskList|TaskGet|SubagentHandback|mcp__the-orca__.*|mcp__ccd_turn__.*)$/
const activity = new Map<string, { doing?: string; at: number }>()

const doingOf = (tool: string, input: Record<string, unknown>): string => {
  const what = [input.command, input.file_path, input.path, input.pattern, input.url, input.query, input.description, input.prompt].map(str).find(Boolean)
  const name = tool.replace(/^mcp__.+?__/, '')
  return what ? `${name}: ${what.replace(/\s+/g, ' ').slice(0, 60)}` : name
}

/** Who waits on the person right now: `main`, or a subagent's id, with what for. */
const waits = new Map<string, string>()

const askedFor = (tool: unknown, input: unknown): string => {
  const i = (input ?? {}) as Record<string, unknown>
  const what = str(i.command) ?? str(i.file_path) ?? str(i.url) ?? str(i.path)
  return clip(`${String(tool ?? 'a tool').replace(/^mcp__/, '')}${what ? ': ' + what.replace(/\s+/g, ' ') : ''}`, MAX_TITLE)
}

/**
 * Calls that wait on the person's own card, not a permission dialog: app, site and folder access,
 * a New session offer, a plan to approve. What they wait for, or undefined for any other call.
 */
const asksPerson = (tool: string, input: Record<string, unknown>): string | undefined => {
  const list = (v: unknown) => (Array.isArray(v) ? v.map(str).filter(Boolean).join(', ') : str(v))
  let what: string | undefined
  if (/^mcp__.+__request_access$/.test(tool)) what = `access to ${list(input.apps) ?? list(input.url) ?? 'an app or a site'}`
  else if (/^mcp__ccd_directory__(request_directory|change_directory)$/.test(tool)) what = `folder access: ${str(input.path) ?? 'a folder'}`
  else if (tool === 'mcp__ccd_session__start_session' && input.initiation === 'offer') what = `a New session card: ${str(input.title) ?? 'a task'}`
  else if (tool === 'ExitPlanMode') what = 'a plan to approve'
  return what === undefined ? undefined : clip(what.replace(/\s+/g, ' '), MAX_TITLE)
}

const mainFact = (waitingFor: string, at: number): Fact => ({
  id: 'main', kind: 'session', title: 'Main session', state: 'waiting', waitingFor, startedAt: at, lastActiveAt: at,
})

/** Lays the current waits over the facts: the main session's own row, and raised hands on subagents. */
const withWaits = (facts: Fact[], at: number): Fact[] => {
  const out = facts
    .filter(f => f.id !== 'main')
    .map(f => {
      if (f.kind !== 'subagent') return f
      const w = waits.get(f.id)
      if (w !== undefined && isLive(f)) return { ...f, state: 'waiting' as const, waitingFor: w }
      if (f.state === 'waiting') return { ...f, state: 'playing' as const, waitingFor: undefined }
      return f
    })
  const main = waits.get('main')
  const prevMain = facts.find(f => f.id === 'main')
  return main === undefined ? out : [...out, prevMain?.waitingFor === main ? prevMain : mainFact(main, at)]
}

async function applyWaits($: EngineInterface): Promise<void> {
  const at = await $.clock.now()
  await update($, factsAtom, list => withWaits(list, at))
}

/** A worker's hand goes up: on the stage at once, and one notification, since its card is easy to miss. */
async function raiseHand($: EngineInterface, id: string, what: string): Promise<void> {
  const isNew = waits.get(id) === undefined
  waits.set(id, what)
  await applyWaits($)
  if (!isNew || id === 'main') return
  const title = (await read($, factsAtom)).find(f => f.id === id)?.title ?? 'A player'
  await $.ui.notify(`✋ ${title} needs you`, { title: 'the-orca', key: `the-orca-wait-${id}` }).catch(() => undefined)
}

// ---------------------------------------------------------------------------
// Subagents: the engine's agent list

type AgentRow = Awaited<ReturnType<EngineInterface['agent']['list']>>[number]

const lastSeen = new Map<string, number>()
const lastTokens = new Map<string, number>()

const stateOfAgent = (s: string): Fact['state'] =>
  s === 'completed' || s === 'idle' ? 'done' : s === 'failed' || s === 'killed' ? 'failed' : 'playing'

async function agentFacts($: EngineInterface, at: number, prev: Map<string, Fact>): Promise<Fact[]> {
  const list = await $.agent.list().catch(() => [] as AgentRow[])
  const out: Fact[] = []
  for (const a of list) {
    lastSeen.set(a.id, at)
    const p = prev.get(a.id)
    const state = stateOfAgent(a.status)
    const moved = lastTokens.has(a.id) && lastTokens.get(a.id) !== a.tokenCount
    lastTokens.set(a.id, a.tokenCount)
    const act = activity.get(a.id)
    out.push({
      id: a.id,
      kind: 'subagent',
      title: clip(a.description || a.type, MAX_TITLE),
      model: a.model ?? a.lastRequest?.model ?? p?.model,
      effort: effortOf(a.effort ?? a.lastRequest?.effort) ?? p?.effort,
      type: a.type,
      state,
      doing: act?.doing ?? p?.doing,
      parentId: a.parentId ?? p?.parentId,
      startedAt: a.startTime || p?.startedAt || at,
      endedAt: state === 'done' || state === 'failed' ? (p?.endedAt ?? at) : undefined,
      lastActiveAt: Math.max(act?.at ?? 0, p?.lastActiveAt ?? 0, moved ? at : 0, a.startTime || 0) || at,
      costUsd: a.cost?.usd ?? p?.costUsd,
    })
  }
  // An agent the engine no longer lists has ended.
  const listed = new Set(list.map(a => a.id))
  for (const f of prev.values()) {
    if (f.kind !== 'subagent' || !isLive(f) || listed.has(f.id)) continue
    if (at - (lastSeen.get(f.id) ?? f.startedAt) < GONE_MS) continue
    out.push({ ...f, state: 'done', waitingFor: undefined, endedAt: f.endedAt ?? at })
  }
  return out
}

// ---------------------------------------------------------------------------
// Side sessions: the desktop app's linked sessions

let hostId = ''

type SessionRow = {
  sessionId: string
  title?: string
  name?: string
  state?: string
  isRunning?: boolean
  startedBy?: string
  branch?: string
  prNumber?: number
  lastActivityAt?: string
}

const sessionInfo = new Map<string, { model?: string; effort?: string; createdAt?: number }>()

/** The sidebar mark says who waits or failed; whether a turn still runs is isRunning's to say (a finished turn can stay marked working). */
const stateOfSession = (r: SessionRow): Fact['state'] =>
  r.state === 'needs_input' ? 'waiting' : r.state === 'failed' ? 'failed' : r.isRunning ? 'playing' : 'done'

/** undefined when the app gave no list: the session facts then stay as they were. */
async function sessionFacts($: EngineInterface, at: number, prev: Map<string, Fact>): Promise<Fact[] | undefined> {
  if (!hostId) return undefined
  const rows = (await mcpJson($, 'ccd_session_mgmt', 'list_sessions', { linked: true, limit: 200 }).catch(() => undefined)) as SessionRow[] | undefined
  if (!Array.isArray(rows)) return undefined
  const byId = new Map(rows.map(r => [r.sessionId, r]))
  // Ours: started by this session, or by one of ours, at any depth.
  const isOurs = (r: SessionRow): boolean => {
    let p = r.startedBy
    for (let i = 0; p && i < 12; i++) {
      if (p === hostId) return true
      p = byId.get(p)?.startedBy
    }
    return false
  }
  const out: Fact[] = []
  for (const r of rows.filter(isOurs)) {
    if (!sessionInfo.has(r.sessionId)) {
      const s = (await mcpJson($, 'ccd_session_mgmt', 'get_session', { session_id: r.sessionId }).catch(() => undefined)) as
        | { model?: string; effort?: string; createdAt?: string }
        | undefined
      sessionInfo.set(r.sessionId, { model: s?.model, effort: s?.effort, createdAt: s?.createdAt ? Date.parse(s.createdAt) : undefined })
    }
    const info = sessionInfo.get(r.sessionId) ?? {}
    const p = prev.get(r.sessionId)
    const state = stateOfSession(r)
    out.push({
      id: r.sessionId,
      kind: 'session',
      title: clip(r.title || r.name || 'session', MAX_TITLE),
      model: info.model ?? p?.model,
      effort: effortOf(info.effort) ?? p?.effort,
      state,
      waitingFor: state === 'waiting' ? 'an approval or a question in that session' : undefined,
      parentId: r.startedBy === hostId ? undefined : r.startedBy,
      startedAt: p?.startedAt ?? info.createdAt ?? at,
      endedAt: state === 'done' || state === 'failed' ? (p?.endedAt ?? at) : undefined,
      lastActiveAt: (r.lastActivityAt ? Date.parse(r.lastActivityAt) : NaN) || p?.lastActiveAt || at,
      branch: r.branch,
      pr: r.prNumber,
    })
  }
  return out
}

// ---------------------------------------------------------------------------
// Gemini runs: the runners' status files

/** When this session started: status files older than that belong to earlier sessions. */
let since = 0
const geminiCache = new Map<string, { mtime: number; w: Record<string, unknown> | null }>()

async function geminiFacts($: EngineInterface, at: number): Promise<Fact[]> {
  const entries = await $.fs.list(GEMINI_DIR).catch(() => [])
  const out: Fact[] = []
  for (const ent of entries) {
    if (ent.kind !== 'file' || !ent.name.endsWith('.json')) continue
    let cached = geminiCache.get(ent.name)
    if (!cached || cached.mtime !== ent.mtimeMs) {
      let w: Record<string, unknown> | null = null
      try {
        w = JSON.parse(String(await $.fs.read(`${GEMINI_DIR}/${ent.name}`))) as Record<string, unknown>
      } catch {
        // mid-write or not ours; the next poll reads it again
      }
      cached = { mtime: ent.mtimeMs, w }
      if (w) geminiCache.set(ent.name, cached)
    }
    const w = cached.w
    if (!w || w.provider !== 'gemini' || !str(w.id)) continue
    const updatedAt = num(w.updatedAt) ?? num(w.startedAt) ?? at
    if (updatedAt < since) continue
    const isStale = w.status === 'running' && at - updatedAt > GEMINI_STALE_MS
    const state: Fact['state'] = isStale || w.status === 'failed' ? 'failed' : w.status === 'done' ? 'done' : 'playing'
    out.push({
      id: `gemini:${String(w.id)}`,
      kind: w.type === 'painter' ? 'painter' : 'gemini',
      title: clip(str(w.description) ?? String(w.id), MAX_TITLE),
      model: str(w.model),
      effort: str(w.effort) ?? effortOfModel(str(w.model)),
      state,
      doing: str(w.stepNote) ? clip(String(w.stepNote), 90) : undefined,
      startedAt: num(w.startedAt) ?? updatedAt,
      endedAt: num(w.endedAt) ?? (state === 'playing' ? undefined : updatedAt),
      lastActiveAt: updatedAt,
      costUsd: num(w.costUsd),
    })
  }
  return out
}

// ---------------------------------------------------------------------------
// The poll: every source, merged into one list, written only when it changed

async function poll($: EngineInterface): Promise<void> {
  const at = await $.clock.now()
  const prev = await read($, factsAtom)
  const prevById = new Map(prev.map(f => [f.id, f]))
  const agents = await agentFacts($, at, prevById)
  const sessions = await sessionFacts($, at, prevById)
  const gemini = await geminiFacts($, at)

  const next = new Map(prevById)
  for (const f of [...agents, ...(sessions ?? []), ...gemini]) next.set(f.id, f)
  if (sessions) {
    // A side session the app no longer lists (archived, deleted) keeps its last state, ended.
    const listed = new Set(sessions.map(f => f.id))
    for (const f of prev) if (f.kind === 'session' && f.id !== 'main' && !listed.has(f.id) && isLive(f)) next.set(f.id, { ...f, state: 'done', waitingFor: undefined, endedAt: at })
  }
  const facts = capFacts(withWaits([...next.values()], at))
  if (JSON.stringify(facts) !== JSON.stringify(prev)) await update($, factsAtom, () => facts)

  // One notification per wait of a side session: when it starts waiting, not on every poll.
  for (const f of facts) {
    if (f.kind !== 'session' || f.id === 'main' || f.state !== 'waiting' || prevById.get(f.id)?.state === 'waiting') continue
    await $.ui.notify(`✋ ${f.title} needs you`, { title: 'the-orca', key: `the-orca-wait-${f.id}` }).catch(() => undefined)
  }
  if (facts.some(isLive)) await update($, nowAtom, () => at)
}

// ---------------------------------------------------------------------------
// The main session's own task list

const MAX_MAIN_TASKS = 50

const tasksOf = (items: unknown): MainTask[] =>
  (Array.isArray(items) ? items : [])
    .map(i => i as Record<string, unknown>)
    .filter(i => str(i.content))
    .slice(0, MAX_MAIN_TASKS)
    .map(i => ({ content: clip(String(i.content).trim(), MAX_TITLE), status: str(i.status) ?? 'pending' }))

/** update_plan's step moves: `advance`, or `done` (1-based) plus `start`. */
const moveTasks = (list: MainTask[], input: Record<string, unknown>): MainTask[] => {
  if (input.advance === true) {
    const i = list.findIndex(t => t.status === 'in_progress')
    const j = list.findIndex((t, k) => k > i && t.status === 'pending')
    return list.map((t, k) => (k === i ? { ...t, status: 'completed' } : k === j ? { ...t, status: 'in_progress' } : t))
  }
  const done = new Set(Array.isArray(input.done) ? input.done.filter((n): n is number => Number.isInteger(n)) : [])
  const start = num(input.start)
  return list.map((t, k) => (done.has(k + 1) ? { ...t, status: 'completed' } : start === k + 1 ? { ...t, status: 'in_progress' } : t))
}

async function noteMainTasks($: EngineInterface, tool: string, input: Record<string, unknown>): Promise<void> {
  if (tool === 'TodoWrite' && Array.isArray(input.todos)) await update($, mainTasksAtom, () => tasksOf(input.todos))
  if (tool !== 'mcp__ccd_turn__update_plan') return
  if (Array.isArray(input.items)) await update($, mainTasksAtom, () => tasksOf(input.items))
  else await update($, mainTasksAtom, list => moveTasks(list, input))
}

// ---------------------------------------------------------------------------
// The drawing's words, colors and presses

/** Creature sizes: a row, a short row; the scene's width; the header's bar. */
const ROW_PX = 32
const SMALL_PX = 24
const SCENE_PX = 560
const HEAD_BAR_PX = 240
const WAIT_TINT = '#f5a52414'
const BAR_PX = 10
const MAX_ROWS = 40
/** Past this many tasks the glyph bar draws one run per state instead of one square per task. */
const GLYPH_TASKS = 24
const STATE_WORD: Record<PlayerState, string> = { planned: 'planned', playing: 'playing', waiting: 'needs you', review: 'in review', done: 'done', failed: 'failed' }
const STATE_COLOR: Record<PlayerState, string> = { planned: '#888780', playing: '#378add', waiting: '#ef9f27', review: '#1d9e75', done: '#1d9e75', failed: '#e24b4a' }
const STATE_GLYPH: Record<PlayerState, string> = { planned: '○', playing: '♪', waiting: '◆', review: '◐', done: '✓', failed: '✗' }
/** The bar's squares where no picture draws: filled when accepted or live, hatched in review, hollow to come. */
const BAR_GLYPH: Record<PlayerState, string> = { planned: '□', playing: '■', waiting: '■', review: '▨', done: '■', failed: '■' }
const BAR_ORDER: readonly PlayerState[] = ['done', 'review', 'failed', 'waiting', 'playing', 'planned']
const TASK_GLYPH: Record<string, string> = { completed: '☑', in_progress: '▶', pending: '☐' }

type Action = 'go' | 'open' | 'stop'
const ACTION_LABEL: Record<Action, string> = { go: 'Go there', open: 'Open', stop: 'Stop' }

/** `claude-opus-5-5` → `Opus 5.5`; a Neon model → `Neon`; another Gemini model by its name. */
const modelLabel = (m?: string): string | undefined => {
  if (!m) return undefined
  const c = /(opus|fable|sonnet|haiku)-(\d+)-(\d+)/i.exec(m)
  if (c?.[1]) return `${c[1].charAt(0).toUpperCase()}${c[1].slice(1).toLowerCase()} ${c[2]}.${c[3]}`
  if (/neon/i.test(m)) return 'Neon'
  return m.replace(/^gemini-/i, 'Gemini ')
}

const ageOf = (ms: number): string => {
  const s = Math.max(0, Math.round(ms / 1000))
  if (s < 60) return `${s}s`
  const m = Math.round(s / 60)
  return m < 60 ? `${m}m` : `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}`
}

const titleOf = (r: Row): string =>
  `${'  '.repeat(r.depth)}${r.depth ? '↳ ' : ''}${r.state === 'waiting' ? '✋ ' : r.isStalled ? '⚠ ' : ''}${r.taskNo ? `${r.taskNo}. ` : ''}${r.title}`

/** Seat, model, effort, state, then what only some rows have: the session chip with its PR or branch, cost, age. */
const metaOf = (r: Row, now: number): string =>
  [
    CAST[r.cast].name,
    modelLabel(r.model),
    r.effort,
    r.isStalled ? 'quiet 10m+' : STATE_WORD[r.state],
    r.kind === 'session' && r.id !== 'main' ? 'session' : undefined,
    r.kind === 'session' ? (r.pr ? `PR #${r.pr}` : r.branch) : undefined,
    r.costUsd ? `≈$${r.costUsd.toFixed(2)}` : undefined,
    r.startedAt ? ageOf((r.endedAt ?? now) - r.startedAt) : undefined,
  ]
    .filter(Boolean)
    .join(' · ')

/** The bar where no picture draws: one square per task in plan order, or past GLYPH_TASKS one run per state. */
const glyphSegments = (s: Stage): { key: string; state: PlayerState; text: string }[] =>
  s.bar.length <= GLYPH_TASKS
    ? s.bar.map((b, i) => ({ key: `bar-${i}`, state: b.state, text: BAR_GLYPH[b.state] }))
    : BAR_ORDER.flatMap(state => {
        const n = s.bar.filter(b => b.state === state).length
        return n ? [{ key: `bar-${state}`, state, text: BAR_GLYPH[state].repeat(Math.max(1, Math.round((n / s.bar.length) * GLYPH_TASKS))) }] : []
      })

/** The few tasks around the one in progress. */
const windowOf = (tasks: MainTask[], size = 8): MainTask[] => {
  const at = Math.max(0, tasks.findIndex(t => t.status === 'in_progress'))
  const from = Math.max(0, Math.min(at - 2, tasks.length - size))
  return tasks.slice(from, from + size)
}

/** Rows whose Stop was refused: Stop stays off them until the next reload. */
const stopRefused = new Set<string>()

/** What a row offers: none on a plan, a Gemini run or the main session itself. */
const actionsOf = (r: Row): Action[] => {
  if (r.id === 'main' || (r.kind !== 'subagent' && r.kind !== 'session')) return []
  const actions: Action[] = r.state === 'waiting' ? ['go', 'stop'] : r.state === 'playing' ? ['open', 'stop'] : ['open']
  return stopRefused.has(r.id) ? actions.filter(a => a !== 'stop') : actions
}

async function openSession($: EngineInterface, id: string): Promise<void> {
  for (const target of ['focus', 'split']) {
    const r = await $.mcp.call('ccd_window', 'open_session_in', { session_id: id, target }).catch(() => undefined)
    if (r && !r.isError) return
  }
  $.ui.toast('Open it from the sidebar: the app did not switch to it.')
}

async function act($: EngineInterface, a: Action, r: Row): Promise<void> {
  try {
    if (a !== 'stop') {
      if (r.kind === 'session') await openSession($, r.id)
      else await $.ui.view({ agentId: r.id })
      return
    }
    // A refusal comes back as an answer, not a throw: say so, and take Stop off the row.
    let refusal: string | undefined
    if (r.kind === 'session') {
      const res = await $.mcp.call('ccd_session_mgmt', 'stop_session', { session_id: r.id })
      if (res.isError) refusal = res.content.map(b => (b as { text?: string }).text ?? '').join(' ').trim() || 'the app refused'
    } else {
      const res = (await $.tool.call({ tool: 'TaskStop', task_id: r.id } as never)) as { deny?: string; isError?: boolean; result?: unknown }
      if (res.deny !== undefined) refusal = res.deny || 'refused'
      else if (res.isError) refusal = typeof res.result === 'string' ? res.result : 'it failed'
    }
    if (refusal === undefined) return $.ui.toast(`Stopping ${r.title}`)
    stopRefused.add(r.id)
    $.ui.toast(clip(`Could not stop ${r.title}: ${refusal}`, 200))
    $.ui.invalidate('ui.render')
  } catch {
    $.ui.toast(`Could not reach ${r.title}`)
  }
}

// ---------------------------------------------------------------------------

export const register: Register = (on, options) => {
  autoOpen = (options as { autoOpen?: string } | undefined)?.autoOpen === 'any' ? 'any' : 'flow'

  on('session.start', async ($, e, next) => {
    const started = await next(e)
    hostId = (await $.env.get('CLAUDE_CODE_HOST_SESSION_ID')) ?? ''
    since = (await $.session.usage().catch(() => undefined))?.startedAt ?? 0
    await $.command.register({ name: 'stage', description: "Show or hide the-orca's stage: every player, what it does and who needs you" })
    await $.tool.register({
      name: 'score',
      description:
        "The orca's score: report the /orca flow's plan to the stage. Call it after presenting the plan " +
        '(title, phase, tasks), each time you accept a task after review (accepted: [its number]), when you start or stop ' +
        'playing a task yourself (playing: the numbers of every task you play now; [] when none), when the phase or the plan ' +
        'changes (tasks), and once at the end with finished: true. Fields left out keep their value. A new title renames the flow; ' +
        'a new title with a plan that shares no task starts a new flow, as does a title or a plan after finished. With no fields ' +
        "it reads the plan back. Each task's title must equal the Agent description, the session title or the Gemini --title " +
        'it is run with; player orca marks a task you play yourself. For the main session only: a call from a worker is ignored.',
      inputSchema: {
        type: 'object',
        properties: {
          title: { type: 'string', description: 'Short name of the whole flow, a few words.' },
          phase: { type: 'string', enum: [...PHASES] },
          tasks: {
            type: 'array',
            maxItems: MAX_TASKS,
            description: 'The planned tasks in order, numbered from 1.',
            items: {
              type: 'object',
              properties: {
                title: { type: 'string', description: 'A few words; reused verbatim as the worker title.' },
                player: { type: 'string', enum: Object.keys(CAST), description: 'The seat that plays it; orca for a task you play yourself.' },
                kind: { type: 'string', enum: [...KINDS], description: 'Left out: a subagent, or the Gemini kind for Gemini seats.' },
                after: { type: 'array', items: { type: 'integer' }, description: 'Numbers of the tasks this one waits for.' },
              },
              required: ['title', 'player'],
            },
          },
          accepted: { type: 'array', items: { type: 'integer', minimum: 1 }, description: 'Numbers of the tasks you just accepted after review; they add to those accepted before.' },
          playing: { type: 'array', items: { type: 'integer', minimum: 1 }, description: 'Numbers of every task you play yourself now (the live check, a takeover); [] when none.' },
          finished: { type: 'boolean', description: 'True once the flow is closed.' },
        },
      },
      isDeferred: false,
    })

    let isBusy = false
    $.clock.every(POLL_MS, () => {
      void (async () => {
        if (isBusy) return
        isBusy = true
        try {
          await poll($)
        } catch {
          // a source that fails this time is asked again at the next poll
        } finally {
          isBusy = false
        }
      })()
    })

    // The stage comes back with the session when it was open.
    if ((await read($, paneAtom)).isOpen) await $.ui.open({ id: PANE, title: 'Stage' }).catch(() => undefined)
    return started
  })

  on('command.run', { command: 'stage' }, async $ => {
    const isOpen = await togglePane($)
    return { text: isOpen ? 'Stage opened.' : 'Stage closed.' }
  })

  on('ui.close', { id: PANE }, async ($, e, next) => {
    const closed = await next(e)
    if (e.origin.kind !== 'unload') await update($, paneAtom, () => ({ isOpen: false, isClosedByUser: true }))
    return closed
  })

  // The score is served here, as savvy-progress serves its progress tool: a report never asks for permission.
  on('tool.call', { tool: SCORE_TOOL }, async ($, e) => {
    if (e.agentId) return { result: 'ignored: only the main session keeps the score' }
    const input = e as unknown as ScoreInput
    // No fields: the plan read back, with each task's state on the stage (after a compaction, say).
    if (SCORE_FIELDS.every(k => input[k] === undefined)) {
      const now = await $.clock.now()
      const score = normScore(await read($, scoreAtom))
      return { result: scoreText(score, score ? buildStage({ now, score, facts: await read($, factsAtom) }) : undefined) }
    }
    const { score, isNew } = mergeScore(await read($, scoreAtom), input, await $.clock.now())
    await update($, scoreAtom, () => score)
    if (isNew) {
      // A new flow starts with a clean stage: the stage leaves out what finished before score.startedAt, and folds close.
      await update($, paneAtom, () => ({ isOpen: true, isClosedByUser: false }))
      await update($, foldsAtom, () => ({ isDoneOpen: false, isMainOpen: false }))
      await $.ui.open({ id: PANE, title: 'Stage' }).catch(() => undefined)
    }
    return { result: `ok: ${score.title} · ${score.phase} · ${acceptedOf(score)}${score.isFinished ? ' · finished' : ''}` }
  })

  // Every call: what a worker is doing, the main session's task list, and the end of a wait.
  on('tool.call', async ($, e, next) => {
    const input = e as unknown as Record<string, unknown>
    const at = await $.clock.now()
    if (e.agentId) activity.set(e.agentId, { doing: QUIET_TOOLS.test(e.tool) ? activity.get(e.agentId)?.doing : doingOf(e.tool, input), at })
    else await noteMainTasks($, e.tool, input).catch(() => undefined)
    // An access or session card waits on the person like a permission dialog: the hand goes up until the call returns.
    const asks = asksPerson(e.tool, input)
    if (asks !== undefined) await raiseHand($, e.agentId ?? 'main', asks).catch(() => undefined)
    try {
      return await next(e)
    } finally {
      // A call that ends after a dialog, answered or not, means the person is no longer asked.
      if (waits.delete(e.agentId ?? 'main')) await applyWaits($).catch(() => undefined)
    }
  })

  on('tool.call', { tool: 'AskUserQuestion' }, async ($, e, next) => {
    if (e.agentId) return next(e)
    const question = (e as unknown as { questions?: { question?: string }[] }).questions?.[0]?.question
    waits.set('main', clip(question?.trim() || 'a question', MAX_TITLE))
    await applyWaits($).catch(() => undefined)
    try {
      return await next(e)
    } finally {
      waits.delete('main')
      await applyWaits($).catch(() => undefined)
    }
  })

  on('classic.PermissionRequest', async ($, e, next) => {
    await raiseHand($, e.agent_id ?? 'main', askedFor(e.tool_name, e.tool_input)).catch(() => undefined)
    return next(e)
  })

  // A new subagent shows at once; with autoOpen "any" it also opens the stage.
  on('agent.spawn', async ($, e, next) => {
    const started = await next(e)
    try {
      if (started.deny === undefined && started.agentId) {
        const at = await $.clock.now()
        const id = started.agentId
        lastSeen.set(id, at)
        await update($, factsAtom, list =>
          list.some(f => f.id === id)
            ? list
            : capFacts([
                ...list,
                {
                  id, kind: 'subagent', title: clip(e.description || e.subagentType || 'agent', MAX_TITLE), model: started.model,
                  type: e.subagentType, state: 'playing', parentId: e.parentAgentId, startedAt: at, lastActiveAt: at,
                } satisfies Fact,
              ]),
        )
        if (autoOpen === 'any' && !(await read($, paneAtom)).isClosedByUser) await openPane($)
      }
    } catch {
      // the stage's bookkeeping never gets in a spawn's way
    }
    return started
  })

  // The stage: the orca's podium, then one row per player, those who need you first.
  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const ui = $.ui.resolve(e)
    const { Box, Text, Button } = ui
    const Svg = e.surface !== 'terminal' && 'Svg' in ui ? ui.Svg : undefined
    const isTerminal = e.surface === 'terminal'
    const score = normScore(await read($, scoreAtom))
    // Reading the poll's clock makes the stage redraw as time passes: ages and ⚠ move on with no new facts.
    const now = Math.max(await read($, nowAtom), await $.clock.now())
    const stage = buildStage({ now, score, facts: await read($, factsAtom) })
    const c = stage.counts

    const buttonsOf = (r: Row) =>
      actionsOf(r).map(a => (
        <Button key={`${a}-${r.id}`} label={ACTION_LABEL[a]} {...(a === 'go' ? { variant: 'primary' as const } : { plain: true as const })} onPress={() => void act($, a, r)} />
      ))

    // The minimized pane: the headline and who needs you, nothing more.
    if (e.props.placement === 'widget') {
      return (
        <Box flexDirection="column">
          <Text wrap="truncate-end">{stage.headline || 'Nothing on stage yet'}</Text>
          {stage.rows
            .filter(r => r.state === 'waiting')
            .map(r => (
              <Box key={`row-${r.id}`} flexDirection="row" gap={1} alignItems="center">
                <Text wrap="truncate-end">{titleOf(r)}</Text>
                {buttonsOf(r)}
              </Box>
            ))}
        </Box>
      )
    }

    const isRoomy = e.props.placement !== 'inline'
    const mainTasks = await read($, mainTasksAtom)
    const folds = await read($, foldsAtom)
    const shown = stage.rows.slice(0, MAX_ROWS)
    const inSection = (s: PlayerState) => shown.filter(r => r.state === s)
    // The orca conducts while anything plays or waits for its review, raises its hand for its own wait, stands ready before the first player, and wears the done tick at the end.
    const conductor: PlayerState = stage.rows.some(r => r.id === 'main' && r.state === 'waiting')
      ? 'waiting'
      : c.playing || c.waiting || c.review
        ? 'playing'
        : c.planned && !score?.isFinished
          ? 'planned'
          : 'done'

    const sprite = (r: Row, px: number) =>
      Svg && r.hasArt ? (
        <Svg source={creatureSvg(r.cast, r.state, px)} alt={`${CAST[r.cast].name}, ${STATE_WORD[r.state]}`} width={px} height={px} />
      ) : (
        <Text color={STATE_COLOR[r.state]}>{STATE_GLYPH[r.state]}</Text>
      )

    const head = (s: PlayerState, label: string, n: number) => (
      <Box key={`sec-${s}`} flexDirection="row" gap={1} alignItems="center">
        <Text color={STATE_COLOR[s]}>●</Text>
        <Text weight="semibold">{label}</Text>
        <Text dimColor>{String(n)}</Text>
      </Box>
    )

    // A worker that needs the person: an amber card, what it waits for, and Go there first.
    const waitCard = (r: Row) => (
      <Box
        key={`row-${r.id}`}
        flexDirection="row"
        gap={1}
        alignItems="center"
        borderStyle="round"
        borderColor={STATE_COLOR.waiting}
        {...(isTerminal ? {} : { backgroundColor: WAIT_TINT })}
        paddingX={1}
      >
        {sprite(r, ROW_PX)}
        <Box flexDirection="column" flexGrow={1}>
          <Text bold color={STATE_COLOR.waiting} wrap="truncate-end">{titleOf(r)}</Text>
          <Text dimColor size="footnote" wrap="truncate-end">{metaOf(r, now)}</Text>
          {r.waitingFor && <Text size="footnote" wrap="truncate-end">{`Waits for ${r.waitingFor}`}</Text>}
        </Box>
        {buttonsOf(r)}
      </Box>
    )

    // A playing or failed worker: who, how, and what it does right now.
    const fullRow = (r: Row) => (
      <Box key={`row-${r.id}`} flexDirection="row" gap={1} alignItems="center">
        {sprite(r, ROW_PX)}
        <Box flexDirection="column" flexGrow={1}>
          <Text wrap="truncate-end">{titleOf(r)}</Text>
          <Text dimColor size="footnote" wrap="truncate-end">{metaOf(r, now)}</Text>
          {isRoomy && r.doing && (
            <Box flexDirection="row" gap={1}>
              <Text color={STATE_COLOR[r.state]} size="footnote">●</Text>
              <Box flexGrow={1}>
                <Text dimColor size="footnote" wrap="truncate-end">{r.doing}</Text>
              </Box>
            </Box>
          )}
        </Box>
        {buttonsOf(r)}
      </Box>
    )

    // An up-next or finished worker: one short line.
    const shortRow = (r: Row, meta: string) => (
      <Box key={`row-${r.id}`} flexDirection="row" gap={1} alignItems="center">
        {sprite(r, SMALL_PX)}
        <Text wrap="truncate-end">{titleOf(r)}</Text>
        <Box flexGrow={1}>
          <Text dimColor size="footnote" wrap="truncate-end">{meta}</Text>
        </Box>
        {buttonsOf(r)}
      </Box>
    )
    const afterOf = (r: Row) => (r.taskNo ? score?.tasks[r.taskNo - 1]?.after : undefined)
    const nextMeta = (r: Row) => [CAST[r.cast].name, afterOf(r)?.length ? `after ${afterOf(r)!.join(', ')}` : undefined].filter(Boolean).join(' · ')
    const doneMeta = (r: Row) =>
      [CAST[r.cast].name, modelLabel(r.model), r.startedAt ? ageOf((r.endedAt ?? now) - r.startedAt) : undefined, r.costUsd ? `≈$${r.costUsd.toFixed(2)}` : undefined]
        .filter(Boolean)
        .join(' · ')

    const waiting = inSection('waiting'), playing = inSection('playing'), failed = inSection('failed')
    const review = inSection('review'), planned = inSection('planned'), done = inSection('done')
    // The heads and the folded line count everyone, also past the rows shown.
    const allDone = stage.rows.filter(r => r.state === 'done')
    const doneCost = allDone.reduce((s, r) => s + (r.costUsd ?? 0), 0)
    const doneTime = allDone.reduce((s, r) => s + (r.startedAt && r.endedAt ? r.endedAt - r.startedAt : 0), 0)
    const doneLine = [`✓ ${allDone.length} done`, doneCost ? `≈$${doneCost.toFixed(2)}` : undefined, doneTime ? ageOf(doneTime) : undefined].filter(Boolean).join(' · ')

    const current = mainTasks.find(t => t.status === 'in_progress') ?? mainTasks.find(t => t.status !== 'completed')
    const mainDone = mainTasks.filter(t => t.status === 'completed').length
    const players = stage.rows.filter(r => r.id !== 'main').map(r => ({ cast: r.cast, state: r.state, no: r.taskNo }))
    const sceneAlt = `Stage: ${c.playing} playing, ${c.waiting} ${c.waiting === 1 ? 'needs' : 'need'} you, ${c.review ? `${c.review} in review, ` : ''}${c.planned} up next, ${c.done} done${c.failed ? `, ${c.failed} failed` : ''}`
    // The one sentence under the bar: amber when someone needs the person, red when something failed; with Go there for a waiting worker.
    const sayRow = stage.say.rowId ? stage.rows.find(r => r.id === stage.say.rowId) : undefined
    const sayGo = stage.say.state === 'waiting' && sayRow && actionsOf(sayRow).includes('go') ? sayRow : undefined
    const sayLook = stage.say.state === 'waiting' || stage.say.state === 'failed' ? { color: STATE_COLOR[stage.say.state] } : { dimColor: true }
    const ledger = `${c.accepted} of ${c.total}`

    return (
      <Box flexDirection="column" gap={1}>
        <Box flexDirection="row" gap={1} alignItems="center">
          {Svg && !(isRoomy && stage.rows.length) && (
            <Svg source={creatureSvg('orca', conductor, ROW_PX)} alt={`The Orca, ${STATE_WORD[conductor]}`} width={ROW_PX} height={ROW_PX} />
          )}
          <Box flexDirection="column" flexGrow={1}>
            <Box flexDirection="row" gap={1} alignItems="center">
              <Box flexGrow={1}>
                <Text weight="semibold" wrap="truncate-end">{score ? score.title : 'The Orca'}</Text>
              </Box>
              {c.total > 0 && <Text dimColor>{ledger}</Text>}
            </Box>
            {stage.bar.length > 0 &&
              (Svg ? (
                <Svg source={ledgerSvg(stage.bar.map(b => b.state), HEAD_BAR_PX, BAR_PX)} alt={`${ledger} accepted${c.review ? `, ${c.review} in review` : ''}`} width={HEAD_BAR_PX} height={BAR_PX} />
              ) : (
                <Box flexDirection="row">
                  {glyphSegments(stage).map(g => (
                    <Text key={g.key} color={STATE_COLOR[g.state]}>{g.text}</Text>
                  ))}
                </Box>
              ))}
            {stage.say.text && (
              <Box flexDirection="row" gap={1} alignItems="center">
                <Box flexGrow={1}>
                  <Text {...sayLook} wrap="truncate-end">{stage.say.text}</Text>
                </Box>
                {sayGo && <Button key={`say-go-${sayGo.id}`} label={ACTION_LABEL.go} variant="primary" onPress={() => void act($, 'go', sayGo)} />}
              </Box>
            )}
          </Box>
        </Box>
        {Svg && isRoomy && stage.rows.length > 0 && <Svg source={sceneSvg(conductor, players, SCENE_PX)} alt={sceneAlt} />}
        {mainTasks.length > 0 && (
          <Box flexDirection="column">
            <Box flexDirection="row" gap={1} alignItems="center">
              <Box flexShrink={0}>
                <Text dimColor>Main session</Text>
              </Box>
              <Box flexGrow={1}>
                <Text wrap="truncate-end">{current ? `▸ ${current.content}` : '✓ all done'}</Text>
              </Box>
              <Text dimColor>{`${mainDone}/${mainTasks.length}`}</Text>
              <Button key="fold-main" label={folds.isMainOpen ? 'Hide' : 'Show'} plain onPress={() => void update($, foldsAtom, f => ({ ...f, isMainOpen: !f.isMainOpen }))} />
            </Box>
            {folds.isMainOpen &&
              windowOf(mainTasks).map(t => (
                <Text dimColor={t.status === 'completed'} wrap="truncate-end">
                  {`${TASK_GLYPH[t.status] ?? '☐'} ${t.content}`}
                </Text>
              ))}
          </Box>
        )}
        {stage.rows.length === 0 && <Text dimColor>Nothing on stage yet: the orca's plan, subagents, side sessions and Gemini runs show up here.</Text>}
        {waiting.length > 0 && head('waiting', 'Needs you', c.waiting)}
        {waiting.map(waitCard)}
        {playing.length > 0 && head('playing', 'Playing', c.playing)}
        {playing.length > 0 && (
          <Box flexDirection="column" gap={isRoomy ? 1 : 0}>
            {playing.map(fullRow)}
          </Box>
        )}
        {failed.length > 0 && head('failed', 'Failed', c.failed)}
        {failed.length > 0 && (
          <Box flexDirection="column" gap={isRoomy ? 1 : 0}>
            {failed.map(fullRow)}
          </Box>
        )}
        {review.length > 0 && head('review', 'In review', c.review)}
        {review.length > 0 && <Box flexDirection="column">{review.map(r => shortRow(r, doneMeta(r)))}</Box>}
        {planned.length > 0 && head('planned', 'Up next', c.planned)}
        {planned.length > 0 && <Box flexDirection="column">{planned.map(r => shortRow(r, nextMeta(r)))}</Box>}
        {done.length > 0 && head('done', 'Done', c.done)}
        {done.length > 0 && (
          <Box flexDirection="row" gap={1} alignItems="center">
            <Box flexGrow={1}>
              <Text color={STATE_COLOR.done} wrap="truncate-end">{doneLine}</Text>
            </Box>
            <Button key="fold-done" label={folds.isDoneOpen ? 'Hide' : 'Show'} plain onPress={() => void update($, foldsAtom, f => ({ ...f, isDoneOpen: !f.isDoneOpen }))} />
          </Box>
        )}
        {done.length > 0 && folds.isDoneOpen && <Box flexDirection="column">{done.map(r => shortRow(r, doneMeta(r)))}</Box>}
        {stage.rows.length > shown.length && <Text dimColor>+{stage.rows.length - shown.length} more</Text>}
      </Box>
    )
  })
}

// Exported for the tests.
export const _internal = { capFacts, mergeScore, taskOf, doingOf, moveTasks, stateOfSession, stateOfAgent }
