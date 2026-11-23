import type { Bot } from 'mineflayer'
import type { Item } from 'prismarine-item'
import pathfinderPkg from 'mineflayer-pathfinder'
import type { Config } from './config.ts'
import { buildIsland } from './island.ts'

const { goals } = pathfinderPkg

const HELP = [
  'Commands: help, status, come, stop, build-island.',
  'build-island makes a test island and needs me to be op. It refuses to build over existing blocks.'
]

export async function handleCommand (bot: Bot, config: Config, message: string): Promise<void> {
  const [command, ...args] = message.toLowerCase().split(/\s+/)

  switch (command) {
    case 'help':
      HELP.forEach((line) => bot.chat(line))
      break
    case 'status':
      status(bot)
      break
    case 'come':
      await come(bot, config.owner)
      break
    case 'stop':
      bot.pathfinder.stop()
      bot.chat('Stopped.')
      break
    case 'build-island':
      await buildIsland(bot, config.owner, args)
      break
    default:
      // Ignore normal chat. Only known commands get a response.
      break
  }
}

function status (bot: Bot): void {
  const pos = bot.entity.position.floored()
  const cobble = bot.inventory.items()
    .filter((item) => item.name === 'cobblestone')
    .reduce((sum, item) => sum + item.count, 0)
  const freeSlots = bot.inventory.emptySlotCount()

  bot.chat(`Health ${Math.round(bot.health)}/20, food ${bot.food}/20, at ${pos.x} ${pos.y} ${pos.z}.`)
  bot.chat(`Holding: ${describeItem(bot.heldItem)}. Cobblestone: ${cobble}. Free slots: ${freeSlots}.`)
}

function describeItem (item: Item | null): string {
  if (!item) return 'nothing'
  if (item.maxDurability) {
    const left = item.maxDurability - (item.durabilityUsed || 0)
    return `${item.name} (${left}/${item.maxDurability} durability)`
  }
  return item.count > 1 ? `${item.count}x ${item.name}` : item.name
}

async function come (bot: Bot, owner: string): Promise<void> {
  const target = bot.players[owner]?.entity
  if (!target) {
    bot.chat(`I can't see you, ${owner}. Come closer and try again.`)
    return
  }

  const { x, y, z } = target.position
  bot.chat('On my way.')
  try {
    await bot.pathfinder.goto(new goals.GoalNear(x, y, z, 1))
    bot.chat('Here!')
  } catch (err) {
    bot.chat(`I couldn't find a safe path to you (${(err as Error).message}).`)
  }
}
