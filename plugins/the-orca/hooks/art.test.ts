import { expect, test } from 'claude-code/testing'

import { CAST } from './cast.mjs'
import type { CastId } from './cast.mjs'
import { ART_CSS, creature, creatureSvg } from './art.mjs'
import type { PlayerState } from './stage.mjs'

const IDS = Object.keys(CAST) as CastId[]
const STATES: PlayerState[] = ['planned', 'playing', 'waiting', 'done', 'failed']

test('every creature draws in every state', () => {
  for (const id of IDS) for (const s of STATES) expect(creature(id, s).includes('<path')).toBe(true)
})

test('each creature fragment stays within 3 KB', () => {
  for (const id of IDS) {
    for (const s of STATES) {
      const size = new TextEncoder().encode(creature(id, s)).length
      if (size > 3072) throw new Error(`${id}/${s} is ${size} bytes`)
    }
  }
})

test('a full stage of eight creatures stays within 60 KB and each carries the shared styles once', () => {
  const svgs = IDS.slice(0, 8).map(id => creatureSvg(id, 'playing'))
  expect(svgs.reduce((n, s) => n + new TextEncoder().encode(s).length, 0) < 60_000).toBe(true)
  for (const s of svgs) expect(s.split(ART_CSS).length).toBe(2)
})

test('states show: a raised hand while waiting, a bow when done, a broken string when failed', () => {
  expect(creature('chef', 'waiting').includes('data-hand')).toBe(true)
  expect(creature('chef', 'done').includes('data-bow')).toBe(true)
  expect(creature('chef', 'failed').includes('data-broken')).toBe(true)
  expect(creature('chef', 'playing').includes('data-hand')).toBe(false)
})

test('only a playing creature animates its costume; a planned one sits dimmed', () => {
  expect(/class="[^"]*\brun\b/.test(creature('racer', 'playing'))).toBe(true)
  expect(/class="[^"]*\brun\b/.test(creature('racer', 'done'))).toBe(false)
  expect(creature('racer', 'planned').includes('opacity=".4"')).toBe(true)
})

test('creatureSvg is a standalone square picture', () => {
  const s = creatureSvg('orca', 'playing', 64)
  expect(s.startsWith('<svg')).toBe(true)
  expect(s.includes('width="64"') && s.includes('height="64"')).toBe(true)
})

test("every moving prop of a costume has its animation rule in ART_CSS", () => {
  for (const id of Object.keys(CAST) as CastId[]) {
    const classes = [...creature(id, 'playing').matchAll(/<g class="([a-z0-9]+)"/g)].map(m => m[1] ?? "")
    for (const prop of classes.filter(c => !['bd', 'la', 'lb'].includes(c))) {
      expect(`${id} ${prop} ${ART_CSS.includes(`.c-${id}.run .${prop}`)}`).toBe(`${id} ${prop} true`)
    }
  }
})

// The app loads each picture as an image, which parses it as strict XML: one value-less attribute
// (fine in HTML) and the picture shows only its alt text.
const xmlProblem = (svg: string): string | undefined => {
  const open: string[] = []
  for (const [tag] of svg.replace(/<style>[\s\S]*?<\/style>/g, '<style></style>').matchAll(/<[^>]*>/g)) {
    if (!/^<\/?[A-Za-z][\w:-]*(\s+[A-Za-z_:][\w:.-]*="[^"<]*")*\s*\/?>$/.test(tag)) return tag.slice(0, 80)
    const name = tag.match(/^<\/?([\w:-]+)/)?.[1] ?? ''
    if (tag.startsWith('</')) {
      if (open.pop() !== name) return `unbalanced </${name}>`
    } else if (!tag.endsWith('/>')) open.push(name)
  }
  return open.length ? `unclosed <${open.at(-1)}>` : undefined
}

test('every creature in every state is well-formed XML, as the app reads it', () => {
  const bad: string[] = []
  for (const id of Object.keys(CAST) as CastId[])
    for (const state of ['planned', 'playing', 'waiting', 'done', 'failed'] as const) {
      const problem = xmlProblem(creatureSvg(id, state, 40))
      if (problem) bad.push(`${id} ${state}: ${problem}`)
    }
  expect(bad).toEqual([])
})
