// The cast: one seat per model and effort, each one Pixel Clawd in a costume, as the
// original savvy-progress dressed its tiers. Pure, shared by the mod and docs/gen-cast.mjs.

export const CAST = {
  orca: { name: 'The Orca', costume: 'orca hood, bow tie and baton', color: '#2b3a5c' },
  racer: { name: 'Racer', costume: 'racing helmet and checkered flag', color: '#1d9e75' },
  chef: { name: 'Chef', costume: 'toque and omelette pan', color: '#378add' },
  engineer: { name: 'Engineer', costume: 'hard hat and wrench', color: '#ba7517' },
  detective: { name: 'Detective', costume: 'deerstalker and magnifier', color: '#d85a30' },
  astronaut: { name: 'Astronaut', costume: 'glass dome and antenna', color: '#7f77dd' },
  'neon-low': { name: 'Glowstick Kid', costume: 'bucket hat and glow stick', color: '#6faf00' },
  'neon-medium': { name: 'Acid Raver', costume: 'acid smiley and two glow sticks', color: '#0aa5c2' },
  'neon-high': { name: 'Vinyl DJ', costume: 'headphones and a spinning record', color: '#e020b0' },
  'neon-xhigh': { name: 'Laser Boss', costume: 'rainbow mohawk and twin lasers', color: '#9b4dff' },
  painter: { name: 'Blob Ross', costume: 'afro, palette and brush', color: '#5b3a24' },
  pirate: { name: 'Pirate Scout', costume: 'tricorn, eye patch and cutlass', color: '#888780' },
}

const OPUS_SEAT = { low: 'racer', medium: 'chef', high: 'engineer', xhigh: 'detective', max: 'detective' }
const HELPERS = new Set(['Explore', 'Plan'])

export function castOf({ model = '', effort, type, isPainter } = {}) {
  if (isPainter) return 'painter'
  if (type && HELPERS.has(type)) return 'pirate'
  const m = model.toLowerCase()
  if (m.includes('fable')) return 'astronaut'
  if (m.includes('opus')) return OPUS_SEAT[effort] ?? 'chef'
  const neon = /neon-(low|medium|high|xhigh)/.exec(m)
  return neon ? `neon-${neon[1]}` : 'pirate'
}
