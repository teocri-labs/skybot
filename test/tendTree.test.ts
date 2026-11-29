import assert from 'node:assert/strict'
import { test } from 'node:test'
import { tendTree } from '../src/tasks/tendTree.ts'
import { TaskRunner } from '../src/tasks/runner.ts'
import { FakeBot, item, makeContext } from './fakeBot.ts'

const SPOT = { x: 3, y: 64, z: 0 }
const CHEST = { x: 6, y: 64, z: 1 }
const QUICK = { growCheckMs: 10, leafDecayMs: 10 }

function setup (inventory = [item('oak_sapling', 1, 9)]) {
  const bot = new FakeBot()
  for (let x = -3; x <= 8; x++) for (let z = -3; z <= 3; z++) bot.setBlock({ x, y: 63, z }, 'dirt')
  bot.inventory = inventory
  // A chopped log drops as an item that falls to the ground below it.
  bot.afterDig = (p) => bot.drops.push({ pos: { ...p, y: 64 }, item: item('oak_log', 1, 0) })
  const { ctx, events } = makeContext(bot, { version: 1, treeSpot: SPOT })
  return { bot, ctx, events, runner: new TaskRunner(ctx) }
}

// Grows an oak 8 logs tall: the bottom 6 are in reach, the top 2 aren't.
function growTree (bot: FakeBot) {
  for (let y = 64; y < 72; y++) bot.setBlock({ ...SPOT, y }, 'oak_log')
}

async function waitFor (condition: () => boolean, timeoutMs = 2000) {
  const start = Date.now()
  while (!condition()) {
    if (Date.now() - start > timeoutMs) throw new Error('timed out waiting')
    await new Promise((resolve) => setTimeout(resolve, 5))
  }
}

test('plants, chops what it can reach, collects safe drops, stores, and replants', async () => {
  const { bot, events, runner } = setup()
  bot.addChest(CHEST)
  runner.start(tendTree, QUICK)
  await waitFor(() => events.some((e) => e.type === 'sapling_planted'))
  assert.equal(bot.blockAt(SPOT)!.name, 'oak_sapling')

  // The sapling grows, and the leaves will drop a sapling nearby and one into the void.
  bot.drops.push({ pos: { x: 3, y: 64, z: 2 }, item: item('oak_sapling', 1, 0) })
  bot.drops.push({ pos: { x: 3, y: 50, z: 6 }, item: item('oak_sapling', 1, 0) })
  bot.unreachable.add('3,50,6')
  growTree(bot)

  await waitFor(() => events.filter((e) => e.type === 'sapling_planted').length === 2)
  await runner.stop()

  const chopped = events.find((e) => e.type === 'tree_chopped')
  assert.deepEqual(chopped?.data, { logs: 6, tooHigh: 2 })
  assert.ok(bot.said.includes('2 logs are too high for me to reach. I\'ll leave them.'))
  assert.equal(bot.drops.length, 1, 'left the drop in the void')
  const chest = bot.chests.get('6,64,1')!
  assert.equal(chest.items.filter((i) => i.name === 'oak_log').reduce((n, i) => n + i.count, 0), 6)
  assert.equal(bot.blockAt(SPOT)!.name, 'oak_sapling', 'replanted')
})

test('waits for the sapling it finds, without planting another', async () => {
  const { bot, events, runner } = setup()
  bot.setBlock(SPOT, 'oak_sapling')
  runner.start(tendTree, QUICK)
  await waitFor(() => bot.said.includes('Waiting for the tree to grow.'))
  await runner.stop()
  assert.equal(events.filter((e) => e.type === 'sapling_planted').length, 0)
})

test('halts when it does not know the tree spot', async () => {
  const bot = new FakeBot()
  const { ctx, events } = makeContext(bot)
  const started = new TaskRunner(ctx).start(tendTree, QUICK)
  assert.ok(started.ok)
  await started.value
  assert.equal(events.find((e) => e.type === 'halted')?.data.reason, 'tree_spot_missing')
})

test('halts when there is no sapling in the inventory or chest', async () => {
  const { bot, events, runner } = setup([])
  bot.addChest(CHEST)
  const started = runner.start(tendTree, QUICK)
  assert.ok(started.ok)
  await started.value
  assert.equal(events.find((e) => e.type === 'halted')?.data.reason, 'no_sapling')
})

test('halts when there is no safe spot to stand next to the tree', async () => {
  const { bot, events, runner } = setup()
  // No ground anywhere around the tree.
  for (let x = -3; x <= 8; x++) for (let z = -3; z <= 3; z++) bot.setBlock({ x, y: 63, z }, 'air')
  const started = runner.start(tendTree, QUICK)
  assert.ok(started.ok)
  await started.value
  assert.equal(events.find((e) => e.type === 'halted')?.data.reason, 'no_stand_spot')
})
