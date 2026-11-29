import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mineCobble } from '../src/tasks/mineCobble.ts'
import { TaskRunner } from '../src/tasks/runner.ts'
import { addGenerator, cobble, FakeBot, makeContext, pickaxe, sticks } from './fakeBot.ts'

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

// With a chest in reach

const CHEST = { x: 0, y: 64, z: 1 }

function fullInventory (bot: FakeBot) {
  // 35 full stacks of cobble plus the pickaxe in slot 36.
  for (let s = 0; s < 35; s++) bot.inventory.push(cobble(64, s < 27 ? 9 + s : 37 + s - 27))
  bot.free = 0
}

test('stores cobble in the chest when the inventory is full, then keeps mining', async () => {
  const { bot, events, runner } = setup()
  fullInventory(bot)
  bot.addChest(CHEST, [], 54)
  runner.start(mineCobble, {})
  await waitFor(() => events.some((e) => e.type === 'block_mined'))
  await runner.stop()

  const stored = events.find((e) => e.type === 'items_stored')
  assert.equal(stored?.type === 'items_stored' && stored.data.count, 35 * 64)
  assert.equal(bot.inventory.filter((i) => i.name === 'stone_pickaxe').length, 1, 'keeps the pickaxe')
  assert.match(bot.said.at(-1)!, /items stored\)\.$/)
})

test('stops and reports when the chest is full', async () => {
  const { bot, events, runner } = setup()
  fullInventory(bot)
  bot.addChest(CHEST, [], 3)
  const started = runner.start(mineCobble, {})
  assert.ok(started.ok)
  await started.value
  assert.equal(halted(events).reason, 'chest_full')
  assert.match(bot.said.at(-1)!, /the chest is full/)
})

test('swaps a worn pickaxe for a fresh one from the chest', async () => {
  const { bot, events, runner } = setup(11)
  bot.addChest(CHEST, [pickaxe(120, 0)])
  runner.start(mineCobble, {})
  await waitFor(() => events.some((e) => e.type === 'pickaxe_swapped'))
  await waitFor(() => events.filter((e) => e.type === 'block_mined').length >= 3)
  await runner.stop()

  const chest = bot.chests.get('0,64,1')!
  assert.deepEqual(chest.items.map((i) => i.durabilityLeft), [10], 'the worn pickaxe went back with 10 uses left')
  assert.ok(bot.heldItem()!.durabilityLeft! < 120 && bot.heldItem()!.durabilityLeft! > 100)
  assert.ok(bot.said.includes('Swapped in a fresh pickaxe from the chest.'))
})

const QUICK_WAIT = { pickaxeWaitMs: 200, pickaxeCheckMs: 20 }

test('waits for a spare pickaxe, then stops when none arrives', async () => {
  const { bot, events, runner } = setup(11)
  bot.addChest(CHEST, [pickaxe(5, 0)])
  const started = runner.start(mineCobble, QUICK_WAIT)
  assert.ok(started.ok)
  await started.value
  assert.equal(halted(events).reason, 'no_spare_pickaxe')
  assert.equal(events.filter((e) => e.type === 'block_mined').length, 1)
  assert.ok(bot.said.some((m) => m.startsWith('My pickaxe is worn and there\'s no spare. Waiting for a pickaxe in the chest')))
})

test('stores the cobble before waiting, and carries on once a pickaxe is put in the chest', async () => {
  const { bot, events, runner } = setup(11)
  bot.inventory.push(cobble(40, 9))
  bot.addChest(CHEST)
  runner.start(mineCobble, { pickaxeWaitMs: 5000, pickaxeCheckMs: 20 })
  await waitFor(() => bot.said.some((m) => m.startsWith('My pickaxe is worn')))

  // The cobble went into the chest, so you can craft a pickaxe from it.
  const chest = bot.chests.get('0,64,1')!
  assert.equal(chest.items.filter((i) => i.name === 'cobblestone').reduce((n, i) => n + i.count, 0), 40)

  chest.items.push(pickaxe(131, 20))
  await waitFor(() => events.some((e) => e.type === 'pickaxe_swapped'))
  const minedBefore = events.filter((e) => e.type === 'block_mined').length
  await waitFor(() => events.filter((e) => e.type === 'block_mined').length > minedBefore)
  await runner.stop()
  assert.equal(halted(events).reason, 'cancelled')
})

test('"store" while mining stores at the next block and keeps going', async () => {
  const { bot, events, runner } = setup()
  bot.addChest(CHEST)
  runner.start(mineCobble, {})
  await waitFor(() => events.filter((e) => e.type === 'block_mined').length >= 2)
  assert.equal(runner.request('store'), 'accepted')
  await waitFor(() => events.some((e) => e.type === 'items_stored'))
  const minedBefore = events.filter((e) => e.type === 'block_mined').length
  await waitFor(() => events.filter((e) => e.type === 'block_mined').length > minedBefore)
  await runner.stop()
  assert.equal(halted(events).reason, 'cancelled')
})

test('uses the chests from base.json', async () => {
  const bot = new FakeBot()
  bot.inventory = [pickaxe(11)]
  addGenerator(bot, SPOT)
  const tools = { x: -1, y: 64, z: 1 }
  bot.addChest(CHEST)
  bot.addChest(tools, [pickaxe(100, 0)])
  const { ctx, events } = makeContext(bot, { version: 1, chests: { storage: CHEST, tools } })
  const runner = new TaskRunner(ctx)
  runner.start(mineCobble, {})
  await waitFor(() => events.some((e) => e.type === 'pickaxe_swapped'))
  await runner.stop()
  const swapped = events.find((e) => e.type === 'pickaxe_swapped')
  assert.deepEqual(swapped?.type === 'pickaxe_swapped' && swapped.data.chest, tools)
})

test('"mine x y z" mines that block and remembers it', async () => {
  const bot = new FakeBot()
  bot.inventory = [pickaxe(12)]
  addGenerator(bot, SPOT)
  // A cobblestone block of the structure, also next to the lava.
  bot.setBlock({ x: -1, y: 63, z: 0 }, 'cobblestone')
  const { ctx, events } = makeContext(bot)
  const started = new TaskRunner(ctx).start(mineCobble, { spot: SPOT })
  assert.ok(started.ok)
  await started.value
  const mined = events.filter((e) => e.type === 'block_mined')
  assert.equal(mined.length, 2)
  assert.deepEqual(ctx.layout.generator, SPOT)
  assert.equal(bot.blockAt({ x: -1, y: 63, z: 0 })!.name, 'cobblestone', 'left the structure alone')
})

test('"mine x y z" refuses a block out of reach', async () => {
  const { ctx, events } = setup()
  const started = new TaskRunner(ctx).start(mineCobble, { spot: { x: 20, y: 63, z: 0 } })
  assert.ok(started.ok)
  await started.value
  assert.equal(halted(events).reason, 'out_of_reach')
})

const TABLE = { x: -1, y: 64, z: -1 }

test('crafts a stone pickaxe from the chest when there is no spare', async () => {
  const { bot, events, runner } = setup(11)
  bot.inventory.push(cobble(40, 9))
  bot.addChest(CHEST, [sticks(4, 0)])
  bot.setBlock(TABLE, 'crafting_table')
  runner.start(mineCobble, QUICK_WAIT)
  await waitFor(() => events.some((e) => e.type === 'crafted' && e.data.made.stone_pickaxe === 1))
  const minedBefore = events.filter((e) => e.type === 'block_mined').length
  await waitFor(() => events.filter((e) => e.type === 'block_mined').length > minedBefore)
  await runner.stop()

  assert.ok(bot.said.includes('Crafted a stone pickaxe at the crafting table.'))
  const chest = bot.chests.get('0,64,1')!
  const inChest = (name: string) => chest.items.filter((i) => i.name === name).reduce((n, i) => n + i.count, 0)
  assert.equal(inChest('cobblestone'), 37)
  assert.equal(inChest('stick'), 2)
  assert.equal(inChest('stone_pickaxe'), 1, 'the worn pickaxe went back')
})

test('waits for sticks, then crafts once they are in the chest', async () => {
  const { bot, events, runner } = setup(11)
  bot.inventory.push(cobble(40, 9))
  bot.addChest(CHEST)
  bot.setBlock(TABLE, 'crafting_table')
  runner.start(mineCobble, { pickaxeWaitMs: 5000, pickaxeCheckMs: 20 })
  await waitFor(() => bot.said.some((m) => m.includes('sticks and cobblestone to craft one')))
  bot.chests.get('0,64,1')!.items.push(sticks(2, 20))
  await waitFor(() => events.some((e) => e.type === 'crafted' && e.data.made.stone_pickaxe === 1))
  await runner.stop()
  assert.equal(halted(events).reason, 'cancelled')
})

async function waitFor (condition: () => boolean, timeoutMs = 2000) {
  const start = Date.now()
  while (!condition()) {
    if (Date.now() - start > timeoutMs) throw new Error('timed out waiting')
    await new Promise((resolve) => setTimeout(resolve, 5))
  }
}
