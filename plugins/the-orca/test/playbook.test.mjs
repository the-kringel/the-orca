// The /orca playbook stays lean and names what the mod and the agents expect.
// Run with: node --test "plugins/the-orca/test/*.test.mjs"
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

const text = readFileSync(new URL('../skills/orca/SKILL.md', import.meta.url), 'utf8')
const [, front = '', body = ''] = /^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/.exec(text) ?? []

test('the playbook stays within 150 lines', () => {
  assert.ok(text.split(/\r?\n/).length <= 150, `${text.split(/\r?\n/).length} lines`)
})

test('only the person starts it, with a task', () => {
  assert.match(front, /^name: orca$/m)
  assert.match(front, /^disable-model-invocation: true$/m)
  assert.match(front, /^argument-hint: <task>$/m)
  assert.match(front, /^description: .+/m)
})

test('it names every Claude seat, the score tool and the app state for a waiting session', () => {
  for (const agent of ['racer', 'chef', 'engineer', 'detective', 'astronaut']) assert.match(body, new RegExp(`\`${agent}\``), agent)
  assert.match(body, /mcp__the-orca__score/)
  assert.match(body, /needs_input/)
})

test('no player the orchestra dropped', () => {
  assert.doesNotMatch(text, /\b(sonnet|hydrogen|argon)\b/i)
})
