export type CastId =
  | 'orca' | 'racer' | 'chef' | 'engineer' | 'detective' | 'astronaut'
  | 'neon-low' | 'neon-medium' | 'neon-high' | 'neon-xhigh'
  | 'painter' | 'pirate'

export const CAST: Record<CastId, { name: string; costume: string; color: string }>

export function castOf(w?: { model?: string; effort?: string; type?: string; isPainter?: boolean }): CastId
