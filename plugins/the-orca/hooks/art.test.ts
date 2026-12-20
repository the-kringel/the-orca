import { expect, test } from 'claude-code/testing'

import { CAST } from './cast.mjs'
import type { CastId } from './cast.mjs'
import { ART_CSS, creature, creatureSvg, ledgerSvg, sceneSvg } from './art.mjs'
import type { ScenePlayer } from './art.mjs'
import type { PlayerState } from './stage.mjs'

const IDS = Object.keys(CAST) as CastId[]
const STATES: PlayerState[] = ['planned', 'playing', 'waiting', 'review', 'done', 'failed']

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

test('states show: a raised hand while waiting, a tick when done, a broken string when failed', () => {
  expect(creature('chef', 'waiting').includes('data-hand')).toBe(true)
  expect(creature('chef', 'done').includes('data-check')).toBe(true)
  expect(creature('chef', 'done').includes('transform=')).toBe(false)
  expect(creature('chef', 'playing').includes('data-check')).toBe(false)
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
    for (const state of STATES) {
      const problem = xmlProblem(creatureSvg(id, state, 40))
      if (problem) bad.push(`${id} ${state}: ${problem}`)
    }
  expect(bad).toEqual([])
})

const many = (re: RegExp, s: string) => (s.match(re) ?? []).length

test('the ledger: well-formed, one segment per task in plan order, review hatched, to come an outline', () => {
  const svg = ledgerSvg(['done', 'done', 'review', 'playing', 'waiting', 'planned'], 240, 10)
  expect(xmlProblem(svg)).toBeUndefined()
  expect(many(/<rect x=/g, svg)).toBe(6)
  expect(many(/fill="url\(#rv\)"/g, svg)).toBe(1)
  expect(many(/fill="none"/g, svg)).toBe(1)
  expect(svg.indexOf('#ef9f27')).toBeGreaterThan(svg.indexOf('#378add'))
  // No review, no pattern; two hundred tasks still fit and stay well-formed.
  expect(ledgerSvg(['planned', 'done']).includes('<pattern')).toBe(false)
  const wide = ledgerSvg(Array.from({ length: 200 }, (_, i) => STATES[i % STATES.length]!))
  expect(xmlProblem(wide)).toBeUndefined()
  expect(wide.length < 131072).toBe(true)
})

test('a player back in review stands by the curtain without the tick; accepted ones wear it', () => {
  const svg = sceneSvg('playing', [{ cast: 'chef', state: 'review', no: 1 }, { cast: 'racer', state: 'done', no: 2 }])
  expect(xmlProblem(svg)).toBeUndefined()
  expect(many(/data-beam="/g, svg)).toBe(0)
  expect(many(/data-check/g, svg)).toBe(1)
})
const CREW: ScenePlayer[] = [
  { cast: 'racer', state: 'done', no: 1 }, { cast: 'chef', state: 'done', no: 2 },
  { cast: 'engineer', state: 'playing', no: 3 }, { cast: 'detective', state: 'waiting', no: 4 },
  { cast: 'painter', state: 'playing', no: 5 }, { cast: 'neon-medium', state: 'planned', no: 6 },
  { cast: 'astronaut', state: 'failed', no: 7 }, { cast: 'pirate', state: 'playing' },
]

test('the stage scene: well-formed, the orca conducts, players on stage stand in a beam with their number, amber for one who needs you', () => {
  const svg = sceneSvg('playing', CREW)
  expect(xmlProblem(svg)).toBeUndefined()
  expect(svg.includes('class="c-orca run"')).toBe(true)
  expect(many(/class="c-/g, svg)).toBe(CREW.length + 1)
  // on stage: engineer, detective, painter and the unplanned pirate; each in a beam, the waiting one's amber
  expect(many(/data-beam="/g, svg)).toBe(4)
  expect(many(/data-beam="amber"/g, svg)).toBe(1)
  expect(['3', '4', '5'].every(n => svg.includes(`data-no="${n}"`))).toBe(true)
  expect(svg.includes('data-no="1"')).toBe(false)
  // the failed one keeps its broken mark; a quiet stage still has its conductor
  expect(svg.includes('data-broken')).toBe(true)
  expect(sceneSvg('done', []).includes('class="c-orca"')).toBe(true)
  expect(svg.includes('prefers-reduced-motion')).toBe(true)
})

test('a crowded stage stays small enough for the app and counts who does not fit', () => {
  const crowd: ScenePlayer[] = (['playing', 'planned', 'done'] as const).flatMap(state =>
    Array.from({ length: 12 }, (_, i) => ({ cast: IDS[i % IDS.length]!, state, no: i + 1 })))
  const svg = sceneSvg('playing', crowd)
  expect(xmlProblem(svg)).toBeUndefined()
  expect(svg.length).toBeLessThan(131072)
  expect(many(/data-more="/g, svg)).toBe(3)
  expect(many(/class="c-/g, svg)).toBeLessThan(20)
})

test('a crowded stage keeps the one who needs you in its amber light', () => {
  const crew: ScenePlayer[] = [
    ...Array.from({ length: 6 }, (_, i) => ({ cast: IDS[(i + 1) % IDS.length]!, state: 'playing' as const, no: i + 1 })),
    { cast: 'detective', state: 'waiting', no: 7 },
  ]
  const svg = sceneSvg('playing', crew)
  expect(many(/data-beam="amber"/g, svg)).toBe(1)
  expect(svg.includes('data-no="7"')).toBe(true)
  // shown in task order all the same
  expect(svg.indexOf('data-no="2"')).toBeLessThan(svg.indexOf('data-no="7"'))
  // an unplanned one that needs you counts as much
  expect(many(/data-beam="amber"/g, sceneSvg('playing', [...crew.slice(0, 6), { cast: 'pirate', state: 'waiting' }]))).toBe(1)
})

test('the curtain call shows the players in the order given: the newest finishers first', () => {
  const order: CastId[] = ['chef', 'racer', 'engineer', 'detective', 'astronaut', 'pirate']
  const svg = sceneSvg('playing', order.map((cast, i) => ({ cast, state: 'done' as const, no: 6 - i })))
  expect(order.slice(0, 4).every(c => svg.includes(`class="c-${c}"`))).toBe(true)
  expect(order.slice(4).some(c => svg.includes(`class="c-${c}"`))).toBe(false)
})

test('before the first player starts the orca stands ready: no tick, not greyed, not conducting', () => {
  const svg = sceneSvg('planned', [{ cast: 'racer', state: 'planned', no: 1 }])
  const orca = svg.match(/<g class="c-orca([^"]*)"([^>]*)>([\s\S]*?)<\/svg>/)
  expect(orca).not.toBeNull()
  expect(orca![1]).toBe('')
  expect(orca![2]!.includes('opacity')).toBe(false)
  expect(orca![3]!.includes('data-check')).toBe(false)
})
