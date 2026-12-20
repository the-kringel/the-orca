import type { CastId } from './cast.mjs'
import type { PlayerState } from './stage.mjs'

export const ART_CSS: string
export function creature(id: CastId, state: PlayerState): string
export function creatureSvg(id: CastId, state: PlayerState, size?: number): string

/** One player as the stage scene draws it: its seat, its state, its task number. */
export type ScenePlayer = { cast: CastId; state: PlayerState; no?: number }
export function sceneSvg(conductor: PlayerState, players: ScenePlayer[], width?: number): string
/** The header's bar: one segment per plan task, in plan order. */
export function ledgerSvg(states: PlayerState[], width?: number, height?: number): string
