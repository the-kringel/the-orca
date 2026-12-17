import { expect, test } from 'claude-code/testing'

import { CAST, castOf } from './cast.mjs'

const OPUS = 'claude-opus-5-5'

test('Opus effort picks the seat: low krill, medium seal, high seahorse, xhigh and max walrus', () => {
  expect(castOf({ model: OPUS, effort: 'low' })).toBe('krill')
  expect(castOf({ model: OPUS, effort: 'medium' })).toBe('seal')
  expect(castOf({ model: OPUS, effort: 'high' })).toBe('seahorse')
  expect(castOf({ model: OPUS, effort: 'xhigh' })).toBe('walrus')
  expect(castOf({ model: OPUS, effort: 'max' })).toBe('walrus')
})

test('Opus with no known effort sits with the seals', () => {
  expect(castOf({ model: OPUS })).toBe('seal')
})

test('Opus ids with a suffix or the short alias still count as Opus', () => {
  expect(castOf({ model: 'claude-opus-5-5[1m]', effort: 'low' })).toBe('krill')
  expect(castOf({ model: 'opus', effort: 'high' })).toBe('seahorse')
})

test('Fable is the narwhal at any effort', () => {
  expect(castOf({ model: 'claude-fable-5-2', effort: 'low' })).toBe('narwhal')
  expect(castOf({ model: 'claude-fable-5-2', effort: 'high' })).toBe('narwhal')
})

test('Gemini Neon picks its glow seat by effort; other Gemini models are stagehands', () => {
  expect(castOf({ model: 'gemini-4-neon-low' })).toBe('neon-low')
  expect(castOf({ model: 'gemini-4-neon-high' })).toBe('neon-high')
  expect(castOf({ model: 'gemini-4-neon-xhigh' })).toBe('neon-xhigh')
  expect(castOf({ model: 'gemini-4-hydrogen-low' })).toBe('crab')
})

test('the painter is Blob Ross whatever model drives it', () => {
  expect(castOf({ isPainter: true, model: 'gemini-4-hydrogen-low' })).toBe('painter')
})

test('Sonnet, Haiku, unknown models and helper agent types are stagehand crabs', () => {
  expect(castOf({ model: 'claude-sonnet-5-5', effort: 'high' })).toBe('crab')
  expect(castOf({ model: 'claude-haiku-5-5' })).toBe('crab')
  expect(castOf({})).toBe('crab')
  expect(castOf({ model: OPUS, effort: 'low', type: 'Explore' })).toBe('crab')
  expect(castOf({ model: OPUS, effort: 'medium', type: 'Plan' })).toBe('crab')
})

test('every cast member has a name, an instrument and a color', () => {
  expect(Object.keys(CAST).sort()).toEqual(
    ['crab', 'krill', 'narwhal', 'neon-high', 'neon-low', 'neon-medium', 'neon-xhigh', 'orca', 'painter', 'seahorse', 'seal', 'walrus'],
  )
  expect(CAST.seal.name).toBe('Cello Seal')
  expect(CAST.painter.name).toBe('Blob Ross')
  for (const c of Object.values(CAST)) {
    expect(c.name.length > 0 && c.instrument.length > 0 && /^#[0-9a-f]{6}$/.test(c.color)).toBe(true)
  }
})
