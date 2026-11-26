import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mineCobble } from '../src/tasks/mineCobble.ts'
import { TaskRunner } from '../src/tasks/runner.ts'
import { addGenerator, FakeBot, makeContext, pickaxe } from './fakeBot.ts'

const SPOT = { x: 1, y: 63, z: 0 }

function setup (durability = 100) {
  const bot = new FakeBot()
  bot.inventory = [pickaxe(durability)]
  addGenerator(bot, SPOT)
  const { ctx, events } = makeContext(bot)
  return { bot, ctx, events, runner: new TaskRunner(ctx) }
}

function halted (events: { type: string, data: any }[]) {
  return events.find((e) => e.type === 'halted')?.data
}

test('stops before the pickaxe breaks', async () => {
  const { bot, events, runner } = setup(15)
  const started = runner.start(mineCobble, {})
  assert.ok(started.ok)
  await started.value

  assert.equal(halted(events).reason, 'pickaxe_worn')
  assert.equal(events.filter((e) => e.type === 'block_mined').length, 5)
  assert.equal(bot.inventory[0].durabilityLeft, 10)
  assert.match(bot.said.at(-1)!, /^Stopped \(after 5 blocks\): my pickaxe is about to break/)
})

test('stop works mid-loop and reports the count', async () => {
  const { bot, events, runner } = setup()
  runner.start(mineCobble, {})
  await new Promise((resolve) => setTimeout(resolve, 100))
  assert.equal(runner.current, 'mineCobble')
  assert.equal(await runner.stop(), true)

  assert.equal(runner.current, null)
  assert.equal(halted(events).reason, 'cancelled')
  const mined = events.filter((e) => e.type === 'block_mined').length
  assert.ok(mined > 0)
  assert.equal(bot.said.at(-1), `Stopped (after ${mined} blocks).`)
})

test('halts right away when the inventory is full', async () => {
  const { bot, events, runner } = setup()
  bot.free = 0
  const started = runner.start(mineCobble, {})
  assert.ok(started.ok)
  await started.value
  assert.equal(halted(events).reason, 'inventory_full')
})

test('halts when there is no pickaxe', async () => {
  const { bot, events, runner } = setup()
  bot.inventory = []
  const started = runner.start(mineCobble, {})
  assert.ok(started.ok)
  await started.value
  assert.equal(halted(events).reason, 'no_pickaxe')
})

test('halts when no generator is nearby', async () => {
  const bot = new FakeBot()
  bot.inventory = [pickaxe(100)]
  const { ctx, events } = makeContext(bot)
  const started = new TaskRunner(ctx).start(mineCobble, {})
  assert.ok(started.ok)
  await started.value
  assert.equal(halted(events).reason, 'generator_not_found')
})

test('uses the generator from base.json when it is in reach', async () => {
  const bot = new FakeBot()
  bot.inventory = [pickaxe(12)]
  addGenerator(bot, SPOT)
  const { ctx, events } = makeContext(bot, { version: 1, generator: SPOT })
  const started = new TaskRunner(ctx).start(mineCobble, {})
  assert.ok(started.ok)
  await started.value
  const found = events.find((e) => e.type === 'generator_found')
  assert.equal(found?.type === 'generator_found' && found.data.source, 'layout')
})

test('refuses a second task while one is running', async () => {
  const { runner } = setup()
  runner.start(mineCobble, {})
  const second = runner.start(mineCobble, {})
  assert.equal(second.ok, false)
  assert.equal(!second.ok && second.reason, 'busy')
  await runner.stop()
})
