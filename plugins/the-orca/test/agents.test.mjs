// The players start lean: a short tool allowlist keeps the skill listing, the deferred MCP tool
// list and the app's browser and desktop tools out of every worker's context.
// Run with: node --test "plugins/the-orca/test/*.test.mjs"
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { test } from 'node:test'

const dir = new URL('../agents/', import.meta.url)
const agents = readdirSync(dir).filter(f => f.endsWith('.md')).map(f => ({ f, text: readFileSync(new URL(f, dir), 'utf8') }))
const front = text => /^---\r?\n([\s\S]*?)\r?\n---/.exec(text)?.[1] ?? ''
const toolsOf = text => (/^tools: (.+)$/m.exec(front(text))?.[1] ?? '').split(',').map(s => s.trim()).filter(Boolean)

test('every seat is there', () => {
  assert.deepEqual(agents.map(a => a.f).sort(), ['astronaut.md', 'chef.md', 'detective.md', 'engineer.md', 'racer.md'])
})

test('each player has a tool allowlist with the shell and file tools and nothing that spawns, browses or loads skills', () => {
  for (const { f, text } of agents) {
    const tools = toolsOf(text)
    for (const need of ['Bash', 'Read', 'Edit', 'Write', 'Glob', 'Grep']) assert.ok(tools.includes(need), `${f} lacks ${need}`)
    for (const t of tools) assert.doesNotMatch(t, /^(Agent|Skill|ToolSearch)$|^mcp__|\*/, `${f} allows ${t}`)
    assert.doesNotMatch(front(text), /^disallowedTools:/m, `${f}: the allowlist already leaves those out`)
  }
})

test('each player works from its brief, drives no screens and stops a hanging command', () => {
  for (const { f, text } of agents) {
    assert.match(text, /Work from the brief/, f)
    assert.match(text, /no app, browser or desktop control/, f)
    assert.match(text, /hangs is a finding/, f)
  }
})
