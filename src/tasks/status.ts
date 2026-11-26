// A quick report, not a long-running task, so it doesn't go through the runner.

import type { InventoryItem } from '../adapter/types.ts'
import { countItem } from '../actions/inventory.ts'
import { readStatus } from '../actions/status.ts'
import type { BotContext } from '../context.ts'

export function describeStatus (ctx: BotContext, currentTask: string | null, progress: string | null): string[] {
  const s = readStatus(ctx)
  const lines = [
    `Health ${Math.round(s.health)}/20, food ${s.food}/20, at ${s.position.x} ${s.position.y} ${s.position.z}.`,
    `Holding: ${describeItem(s.held)}. Cobblestone: ${countItem(ctx, 'cobblestone')}. Free slots: ${s.freeSlots}.`
  ]
  if (currentTask) lines.push(`Working on: ${currentTask}${progress ? `, ${progress}` : ''}.`)
  return lines
}

function describeItem (item: InventoryItem | null): string {
  if (!item) return 'nothing'
  if (item.durabilityLeft !== null) return `${item.name} (${item.durabilityLeft}/${item.maxDurability} durability)`
  return item.count > 1 ? `${item.count}x ${item.name}` : item.name
}
