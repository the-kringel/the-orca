// Draws the README lineup (docs/cast.svg) and one badge per creature (docs/cast/<id>.svg)
// from the same sprites the stage uses. Run: node docs/gen-cast.mjs
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { CAST } from '../plugins/the-orca/hooks/cast.mjs'
import { ART_CSS, creature, creatureSvg } from '../plugins/the-orca/hooks/art.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const SEAT = {
  orca: 'your main session', krill: 'Opus 5.5 · low', seal: 'Opus 5.5 · medium', seahorse: 'Opus 5.5 · high',
  walrus: 'Opus 5.5 · xhigh', narwhal: 'Fable 5.2 · high', 'neon-low': 'Gemini Neon · low', 'neon-medium': 'Gemini Neon · medium',
  'neon-high': 'Gemini Neon · high', 'neon-xhigh': 'Gemini Neon · xhigh', painter: 'Antigravity images', crab: 'Explore, Plan, others',
}
const FONT = "-apple-system,'Segoe UI',Helvetica,Arial,sans-serif"
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;')

const W = 960
const CELL = 192
const SIZE = 96
const seat = (id, x, y, size = SIZE) => `<svg x="${x - size / 2}" y="${y}" width="${size}" height="${size}" viewBox="0 0 24 24">${creature(id, 'playing')}</svg>
<text x="${x}" y="${y + size + 18}" text-anchor="middle" font-family="${FONT}" font-size="15" font-weight="600" fill="#f4f1ea">${esc(CAST[id].name)}</text>
<text x="${x}" y="${y + size + 36}" text-anchor="middle" font-family="${FONT}" font-size="12" fill="#a9b4c6">${esc(SEAT[id])}</text>`
const row = (ids, y) => ids.map((id, i) => seat(id, W / 2 + (i - (ids.length - 1) / 2) * CELL, y)).join('\n')
const label = (text, y) => `<text x="24" y="${y}" font-family="${FONT}" font-size="12" font-weight="700" letter-spacing="1" fill="#7d8aa3">${text}</text>`

const lineup = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} 640" width="${W}" height="640">
${ART_CSS}
<rect width="${W}" height="640" rx="18" fill="#141a26"/>
<rect x="${W / 2 - 90}" y="150" width="180" height="22" rx="4" fill="#5a3b26"/>
${seat('orca', W / 2, 18, 132)}
${seat('crab', W - 110, 60, 64)}
${label('THE CLAUDE SECTION', 222)}
${row(['krill', 'seal', 'seahorse', 'walrus', 'narwhal'], 232)}
${label('THE GLOW SECTION · GEMINI', 422)}
${row(['neon-low', 'neon-medium', 'neon-high', 'neon-xhigh', 'painter'], 432)}
</svg>
`

mkdirSync(join(here, 'cast'), { recursive: true })
writeFileSync(join(here, 'cast.svg'), lineup)
for (const id of Object.keys(CAST)) writeFileSync(join(here, 'cast', `${id}.svg`), creatureSvg(id, 'playing', 64))
console.log(`docs/cast.svg ${lineup.length} bytes, ${Object.keys(CAST).length} badges`)
