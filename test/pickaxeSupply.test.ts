import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ensurePickaxe } from '../src/actions/pickaxeSupply.ts'
import { cobble, FakeBot, makeContext, pickaxe, sticks } from './fakeBot.ts'

const CHEST = { x: 0, y: 64, z: 1 }
const TOOLS = { x: -1, y: 64, z: 1 }
const TABLE = { x: -1, y: 64, z: -1 }

function setup (held = 5) {
  const bot = new FakeBot()
  bot.inventory = [pickaxe(held), cobble(20, 10)]
  const { ctx, events } = makeContext(bot)
  return { bot, ctx, events }
}

test('a usable pickaxe in hand needs no chest visit', async () => {
  const { bot, ctx } = setup(100)
  bot.addChest(CHEST)
  const result = await ensurePickaxe(ctx, { storageChest: CHEST, toolChest: CHEST, craftingTable: null }, 10, 't')
  assert.deepEqual(result.pickaxe, { ok: true, value: 'held' })
  assert.equal(bot.chestOpens, 0)
})

test('a shared chest is opened once to store, return the worn pickaxe and swap', async () => {
  const { bot, ctx } = setup()
  bot.addChest(CHEST, [pickaxe(100, 0)])
  const result = await ensurePickaxe(ctx, { storageChest: CHEST, toolChest: CHEST, craftingTable: null }, 10, 't')
  assert.deepEqual(result.pickaxe, { ok: true, value: 'swapped' })
  assert.equal(result.stored, 20)
  assert.equal(bot.chestOpens, 1)
  assert.equal(bot.heldItem()?.durabilityLeft, 100)
})

test('crafts from a shared chest in the same visit', async () => {
  const { bot, ctx, events } = setup()
  bot.addChest(CHEST, [sticks(2, 0)])
  bot.setBlock(TABLE, 'crafting_table')
  const result = await ensurePickaxe(ctx, { storageChest: CHEST, toolChest: CHEST, craftingTable: TABLE }, 10, 't')
  assert.deepEqual(result.pickaxe, { ok: true, value: 'crafted' })
  assert.equal(bot.chestOpens, 1)
  assert.ok(events.some((e) => e.type === 'pickaxe_crafted'))
})

test('with separate chests, stores in one and swaps from the other', async () => {
  const { bot, ctx } = setup()
  bot.addChest(CHEST)
  bot.addChest(TOOLS, [pickaxe(100, 0)])
  const result = await ensurePickaxe(ctx, { storageChest: CHEST, toolChest: TOOLS, craftingTable: null }, 10, 't')
  assert.deepEqual(result.pickaxe, { ok: true, value: 'swapped' })
  assert.equal(bot.chests.get('0,64,1')!.items[0].name, 'cobblestone')
  assert.equal(bot.chests.get('-1,64,1')!.items[0].durabilityLeft, 5, 'the worn pickaxe went to the tools chest')
})

test('nothing to swap or craft means try again later', async () => {
  const { bot, ctx } = setup()
  bot.addChest(CHEST)
  bot.setBlock(TABLE, 'crafting_table')
  const result = await ensurePickaxe(ctx, { storageChest: CHEST, toolChest: CHEST, craftingTable: TABLE }, 10, 't')
  assert.equal(!result.pickaxe.ok && result.pickaxe.reason, 'no_spare_pickaxe')
})

test('without a chest or table, says why there is no pickaxe', async () => {
  const { ctx } = setup()
  const result = await ensurePickaxe(ctx, { storageChest: null, toolChest: null, craftingTable: null }, 10, 't')
  assert.equal(!result.pickaxe.ok && result.pickaxe.reason, 'pickaxe_worn')
})
