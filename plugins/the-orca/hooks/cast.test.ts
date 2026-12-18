import { expect, test } from 'claude-code/testing'

import { CAST, castOf } from './cast.mjs'

const OPUS = 'claude-opus-5-5'

test('Opus effort picks the seat: low racer, medium chef, high engineer, xhigh and max detective', () => {
  expect(castOf({ model: OPUS, effort: 'low' })).toBe('racer')
  expect(castOf({ model: OPUS, effort: 'medium' })).toBe('chef')
  expect(castOf({ model: OPUS, effort: 'high' })).toBe('engineer')
  expect(castOf({ model: OPUS, effort: 'xhigh' })).toBe('detective')
  expect(castOf({ model: OPUS, effort: 'max' })).toBe('detective')
})

test('Opus with no known effort sits with the chefs', () => {
  expect(castOf({ model: OPUS })).toBe('chef')
})

test('Opus ids with a suffix or the short alias still count as Opus', () => {
  expect(castOf({ model: 'claude-opus-5-5[1m]', effort: 'low' })).toBe('racer')
  expect(castOf({ model: 'opus', effort: 'high' })).toBe('engineer')
})

test('Fable is the astronaut at any effort', () => {
  expect(castOf({ model: 'claude-fable-5-2', effort: 'low' })).toBe('astronaut')
  expect(castOf({ model: 'claude-fable-5-2', effort: 'high' })).toBe('astronaut')
})

test('Gemini Neon picks its glow seat by effort; other Gemini models are pirate scouts', () => {
  expect(castOf({ model: 'gemini-4-neon-low' })).toBe('neon-low')
  expect(castOf({ model: 'gemini-4-neon-high' })).toBe('neon-high')
  expect(castOf({ model: 'gemini-4-neon-xhigh' })).toBe('neon-xhigh')
  expect(castOf({ model: 'gemini-4-hydrogen-low' })).toBe('pirate')
})

test('the painter is Blob Ross whatever model drives it', () => {
  expect(castOf({ isPainter: true, model: 'gemini-4-hydrogen-low' })).toBe('painter')
})

test('Sonnet, Haiku, unknown models and helper agent types are pirate scouts', () => {
  expect(castOf({ model: 'claude-sonnet-5-5', effort: 'high' })).toBe('pirate')
  expect(castOf({ model: 'claude-haiku-5-5' })).toBe('pirate')
  expect(castOf({})).toBe('pirate')
  expect(castOf({ model: OPUS, effort: 'low', type: 'Explore' })).toBe('pirate')
  expect(castOf({ model: OPUS, effort: 'medium', type: 'Plan' })).toBe('pirate')
})

test('every cast member has a name, a costume and a color', () => {
  expect(Object.keys(CAST).sort()).toEqual(
    ['astronaut', 'chef', 'detective', 'engineer', 'neon-high', 'neon-low', 'neon-medium', 'neon-xhigh', 'orca', 'painter', 'pirate', 'racer'],
  )
  expect(CAST.chef.name).toBe('Chef')
  expect(CAST.painter.name).toBe('Blob Ross')
  for (const c of Object.values(CAST)) {
    expect(c.name.length > 0 && c.costume.length > 0 && /^#[0-9a-f]{6}$/.test(c.color)).toBe(true)
  }
})
