// A quick report, not a long-running task, so it doesn't go through the runner.

import type { InventoryItem } from '../adapter/types.ts'
import { countItem } from '../actions/inventory.ts'
import type { BotContext } from '../context.ts'

export function describeStatus (ctx: BotContext, currentTask: string | null, progress: string | null): string[] {
  const { bot } = ctx
  const p = bot.position()
  const lines = [
    `Health ${Math.round(bot.health())}/20, food ${bot.food()}/20, at ${Math.floor(p.x)} ${Math.floor(p.y)} ${Math.floor(p.z)}.`,
    `Holding: ${describeItem(bot.heldItem())}. Cobblestone: ${countItem(ctx, 'cobblestone')}. Free slots: ${bot.emptySlots()}.`
  ]
  if (currentTask) lines.push(`Working on: ${currentTask}${progress ? `, ${progress}` : ''}.`)
  return lines
}

function describeItem (item: InventoryItem | null): string {
  if (!item) return 'nothing'
  if (item.durabilityLeft !== null) return `${item.name} (${item.durabilityLeft}/${item.maxDurability} durability)`
  return item.count > 1 ? `${item.count}x ${item.name}` : item.name
}
