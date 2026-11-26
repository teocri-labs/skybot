import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { loadLayout, saveLayout } from '../src/layout/store.ts'
import { islandLayout } from '../src/tasks/buildIsland.ts'

const tmp = (name: string) => path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'skybot-')), name)

test('a missing base.json is an empty layout', () => {
  assert.deepEqual(loadLayout(tmp('base.json')), { version: 1 })
})

test('the island layout round-trips through base.json', () => {
  const file = tmp('base.json')
  const layout = islandLayout({ x: 10, y: 64, z: -5 })
  saveLayout(file, layout)
  assert.deepEqual(loadLayout(file), layout)
  assert.deepEqual(layout.generator, { x: 10, y: 63, z: -8 })
})

test('an invalid base.json fails with a clear message', () => {
  const file = tmp('base.json')
  fs.writeFileSync(file, JSON.stringify({ version: 2, generator: { x: 1, y: 2 } }))
  assert.throws(() => loadLayout(file), /doesn't match the layout schema[\s\S]*version[\s\S]*generator\.z/)
})

test('base.json that is not JSON fails at load', () => {
  const file = tmp('base.json')
  fs.writeFileSync(file, '{ nope')
  assert.throws(() => loadLayout(file), /not valid JSON/)
})
