// The orchestra: which creature plays for a worker, from the model and effort it runs on.
// The model sets the section, the effort sets the seat.

export const CAST = {
  orca: { name: 'The Orca', instrument: 'baton', color: '#1f2a44' },
  krill: { name: 'Triangle Krill', instrument: 'triangle', color: '#f08a7e' },
  seal: { name: 'Cello Seal', instrument: 'cello', color: '#8a9bb0' },
  seahorse: { name: 'Harp Seahorse', instrument: 'harp', color: '#f2b84b' },
  walrus: { name: 'Double-bass Walrus', instrument: 'double bass', color: '#a0785a' },
  narwhal: { name: 'Narwhal Concertmaster', instrument: 'violin', color: '#9fc4e8' },
  'neon-low': { name: 'Theremin Jelly', instrument: 'theremin', color: '#7cf7d4' },
  'neon-medium': { name: 'Synth Jelly', instrument: 'synth', color: '#5ce1ff' },
  'neon-high': { name: 'Keytar Squid', instrument: 'keytar', color: '#ff5cf0' },
  'neon-xhigh': { name: 'Laser Lanternfish', instrument: 'twin lasers', color: '#b6ff3c' },
  painter: { name: 'Blob Ross', instrument: 'palette and eight brushes', color: '#c77dff' },
  crab: { name: 'Stagehand Crab', instrument: 'flashlight', color: '#e4572e' },
}

const OPUS_SEAT = { low: 'krill', medium: 'seal', high: 'seahorse', xhigh: 'walrus', max: 'walrus' }
const HELPERS = new Set(['Explore', 'Plan'])

export function castOf({ model = '', effort, type, isPainter } = {}) {
  if (isPainter) return 'painter'
  if (type && HELPERS.has(type)) return 'crab'
  const m = model.toLowerCase()
  if (m.includes('fable')) return 'narwhal'
  if (m.includes('opus')) return OPUS_SEAT[effort] ?? 'seal'
  const neon = /neon-(low|medium|high|xhigh)/.exec(m)
  return neon ? `neon-${neon[1]}` : 'crab'
}
