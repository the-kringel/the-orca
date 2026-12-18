import type { CastId } from '../types'

export type { CastId }

export const CAST: Record<CastId, { name: string; costume: string; color: string }>

export function castOf(w?: { model?: string; effort?: string; type?: string; isPainter?: boolean }): CastId
