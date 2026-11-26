import type { InventoryItem, Pos } from '../adapter/types.ts'
import type { BotContext } from '../context.ts'

export interface BotStatus {
  health: number
  food: number
  position: Pos
  held: InventoryItem | null
  freeSlots: number
}

export function readStatus (ctx: BotContext): BotStatus {
  const p = ctx.bot.position()
  return {
    health: ctx.bot.health(),
    food: ctx.bot.food(),
    position: { x: Math.floor(p.x), y: Math.floor(p.y), z: Math.floor(p.z) },
    held: ctx.bot.heldItem(),
    freeSlots: ctx.bot.emptySlots()
  }
}
