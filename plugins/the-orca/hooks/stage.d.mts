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
  counts: { playing: number; waiting: number; done: number; failed: number; planned: number; total: number; accepted: number }
  headline: string
  costUsd: number
}

export const STALL_MS: number
export const MAX_ART: number
export function buildStage(input: { now: number; score: Score | null; facts: Fact[] }): Stage
