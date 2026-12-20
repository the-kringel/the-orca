import type { CastId, Fact, Phase, PlayerState, Score, ScoreTask, WorkerKind } from '../types'

export type { Fact, Phase, PlayerState, Score, ScoreTask, WorkerKind }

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
  /** With a plan, `total` and `accepted` count its tasks; with none, the workers. */
  counts: { playing: number; waiting: number; review: number; done: number; failed: number; planned: number; total: number; accepted: number }
  /** What matters now, in one sentence, the state that colours it and the row it names. */
  say: { text: string; state: PlayerState; rowId?: string }
  /** `say` plus `accepted of total`, for the widget and alt text. */
  headline: string
  costUsd: number
}

export const STALL_MS: number
export const MAX_ART: number
export function ageOf(ms: number): string
export function buildStage(input: { now: number; score: Score | null; facts: Fact[] }): Stage
