import type { CastId } from './cast.mjs'

export type PlayerState = 'planned' | 'playing' | 'waiting' | 'done' | 'failed'
export type WorkerKind = 'subagent' | 'session' | 'gemini' | 'painter'
export type Phase = 'plan' | 'design' | 'play' | 'review' | 'close'

export type ScoreTask = { title: string; player: CastId; kind: WorkerKind; after?: number[] }
export type Score = { title: string; phase: Phase; tasks: ScoreTask[]; accepted: number; isFinished: boolean }

export type Fact = {
  id: string
  kind: WorkerKind
  title: string
  model?: string
  effort?: string
  type?: string
  state: Exclude<PlayerState, 'planned'>
  waitingFor?: string
  doing?: string
  parentId?: string
  startedAt: number
  endedAt?: number
  lastActiveAt: number
  costUsd?: number
  branch?: string
  pr?: number
}

export type Row = {
  id: string
  kind: WorkerKind | 'planned'
  title: string
  cast: CastId
  model?: string
  effort?: string
  state: PlayerState
  isStalled: boolean
  doing?: string
  waitingFor?: string
  startedAt?: number
  endedAt?: number
  costUsd?: number
  depth: number
  branch?: string
  pr?: number
  hasArt: boolean
  taskNo?: number
}

export type Stage = {
  rows: Row[]
  bar: { state: PlayerState; title: string }[]
  counts: { playing: number; waiting: number; done: number; failed: number; planned: number; total: number; accepted: number }
  headline: string
  costUsd: number
}

export const STALL_MS: number
export const MAX_ART: number
export function buildStage(input: { now: number; score: Score | null; facts: Fact[] }): Stage
