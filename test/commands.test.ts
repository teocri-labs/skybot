import assert from 'node:assert/strict'
import { test } from 'node:test'
import { commands, dispatch } from '../src/commands/registry.ts'
import type { CommandContext } from '../src/commands/types.ts'
import { CraftTally } from '../src/events/craftTally.ts'
import { TaskRunner } from '../src/tasks/runner.ts'
import { addGenerator, FakeBot, makeContext, pickaxe } from './fakeBot.ts'

function setup () {
  const bot = new FakeBot()
  bot.inventory = [pickaxe(100)]
  addGenerator(bot, { x: 1, y: 63, z: 0 })
  const { ctx, events } = makeContext(bot)
  const runner = new TaskRunner(ctx)
  const cc: CommandContext = { ctx, runner, commandNames: commands.map((c) => c.name), crafts: new CraftTally(ctx.log), reply: (m) => bot.chat(m) }
  return { bot, events, runner, cc }
}

test('help lists every command', async () => {
  const { bot, cc } = setup()
  await dispatch(cc, 'help')
  assert.equal(bot.said[0], 'Commands: help, status, come, mine, store, crafted, trees, tree, tree-stand, stop, build-island.')
})

test('normal chat is ignored', async () => {
  const { bot, events, cc } = setup()
  await dispatch(cc, 'hello there')
  assert.equal(bot.said.length, 0)
  assert.equal(events.length, 0)
})

test('mine, status and stop', async () => {
  const { bot, runner, cc } = setup()
  await dispatch(cc, 'mine')
  await new Promise((resolve) => setTimeout(resolve, 60))
  await dispatch(cc, 'status')
  assert.ok(bot.said.some((m) => /^Working on: mineCobble, \d+ blocks mined\.$/.test(m)))
  await dispatch(cc, 'stop')
  assert.equal(runner.current, null)
  assert.match(bot.said.at(-1)!, /^Stopped \(after \d+ blocks\)\.$/)
})

test('stop with nothing running says so', async () => {
  const { bot, cc } = setup()
  await dispatch(cc, 'stop')
  assert.equal(bot.said.at(-1), 'I wasn\'t doing anything.')
})

test('build-island rejects bad coordinates with usage', async () => {
  const { bot, cc } = setup()
  await dispatch(cc, 'build-island 1 2')
  assert.equal(bot.said.at(-1), 'Usage: build-island [x y z] [force]')
})

test('build-island refuses to build over existing blocks', async () => {
  const { bot, events, runner, cc } = setup()
  bot.setBlock({ x: 0, y: 64, z: 0 }, 'grass_block')
  await dispatch(cc, 'build-island')
  while (runner.current) await new Promise((resolve) => setTimeout(resolve, 5))
  const halted = events.find((e) => e.type === 'halted')
  assert.equal(halted?.data.reason, 'area_not_empty')
  assert.ok(!bot.said.some((m) => m.startsWith('/fill')))
})

test('store when idle stores into the chest in reach', async () => {
  const { bot, runner, cc } = setup()
  bot.inventory.push({ name: 'cobblestone', count: 12, stackSize: 64, slot: 9, durabilityLeft: null, maxDurability: null })
  bot.addChest({ x: 0, y: 64, z: 1 })
  await dispatch(cc, 'store')
  while (runner.current) await new Promise((resolve) => setTimeout(resolve, 5))
  assert.equal(bot.said.at(-1), 'Stored 12 items in the chest.')
})

test('store without a chest in reach says so', async () => {
  const { bot, runner, cc } = setup()
  await dispatch(cc, 'store')
  while (runner.current) await new Promise((resolve) => setTimeout(resolve, 5))
  assert.equal(bot.said.at(-1), 'Stopped: there\'s no chest in my reach.')
})

test('store while walking over is refused', async () => {
  const { bot, runner, cc } = setup()
  bot.goto = () => new Promise(() => {})
  bot.players.set('Owner', { x: 3, y: 64, z: 3 })
  await dispatch(cc, 'come')
  await dispatch(cc, 'store')
  assert.equal(bot.said.at(-1), 'I can\'t store while doing goToOwner. Say "stop" first.')
  assert.equal(runner.current, 'goToOwner')
})

test('"mine" takes x y z, and rejects anything else', async () => {
  const { bot, runner, cc } = setup()
  await dispatch(cc, 'mine 1 two 3')
  assert.equal(runner.current, null)
  assert.match(bot.said.at(-1)!, /x y z/)
  await dispatch(cc, 'mine 1 63 0')
  assert.equal(runner.current, 'mineCobble')
  await runner.stop()
})

test('"crafted" sums up the crafts since the start', async () => {
  const { bot, cc } = setup()
  await dispatch(cc, 'crafted')
  assert.equal(bot.said.at(-1), 'I haven\'t crafted anything since I started.')
  const table = { x: 0, y: 64, z: 0 }
  cc.ctx.log.emit({ type: 'crafted', task: 't', data: { made: { stick: 4 }, used: { oak_planks: 2 }, table } })
  cc.ctx.log.emit({ type: 'crafted', task: 't', data: { made: { stone_pickaxe: 1 }, used: { cobblestone: 3, stick: 2 }, table } })
  await dispatch(cc, 'crafted')
  assert.equal(bot.said.at(-1), 'Since I started, I crafted 4 stick, 1 stone_pickaxe, and used 2 oak_planks, 3 cobblestone, 2 stick.')
})

test('"tree x y z" remembers the tree spot', async () => {
  const { bot, cc } = setup()
  await dispatch(cc, 'tree 3 64 0')
  assert.deepEqual(cc.ctx.layout.treeSpot, { x: 3, y: 64, z: 0 })
  assert.match(bot.said.at(-1)!, /the tree grows at 3 64 0/)
})
