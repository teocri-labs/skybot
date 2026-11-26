import assert from 'node:assert/strict'
import { test } from 'node:test'
import { commands, dispatch } from '../src/commands/registry.ts'
import type { CommandContext } from '../src/commands/types.ts'
import { TaskRunner } from '../src/tasks/runner.ts'
import { addGenerator, FakeBot, makeContext, pickaxe } from './fakeBot.ts'

function setup () {
  const bot = new FakeBot()
  bot.inventory = [pickaxe(100)]
  addGenerator(bot, { x: 1, y: 63, z: 0 })
  const { ctx, events } = makeContext(bot)
  const runner = new TaskRunner(ctx)
  const cc: CommandContext = { ctx, runner, commandNames: commands.map((c) => c.name), reply: (m) => bot.chat(m) }
  return { bot, events, runner, cc }
}

test('help lists every command', async () => {
  const { bot, cc } = setup()
  await dispatch(cc, 'help')
  assert.equal(bot.said[0], 'Commands: help, status, come, mine, stop, build-island.')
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
