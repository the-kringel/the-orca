export type CastId =
  | 'orca' | 'krill' | 'seal' | 'seahorse' | 'walrus' | 'narwhal'
  | 'neon-low' | 'neon-medium' | 'neon-high' | 'neon-xhigh'
  | 'painter' | 'crab'

export const CAST: Record<CastId, { name: string; instrument: string; color: string }>

export function castOf(w?: { model?: string; effort?: string; type?: string; isPainter?: boolean }): CastId
