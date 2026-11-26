import type { InventoryItem } from '../adapter/types.ts'
import type { BotContext } from '../context.ts'
import { fail, ok, type Result } from './result.ts'

export function countItem (ctx: BotContext, name: string): number {
  return ctx.bot.items().filter((item) => item.name === name).reduce((sum, item) => sum + item.count, 0)
}

export function hasRoomFor (ctx: BotContext, name: string): boolean {
  if (ctx.bot.emptySlots() > 0) return true
  return ctx.bot.items().some((item) => item.name === name && item.count < item.stackSize)
}

export function isPickaxe (item: InventoryItem): boolean {
  return item.name.endsWith('_pickaxe')
}

// Equips the pickaxe with the most uses left, as long as it has more than
// minDurability. Stopping early means a pickaxe never actually breaks.
export async function equipBestPickaxe (ctx: BotContext, minDurability: number): Promise<Result<InventoryItem>> {
  const pickaxes = ctx.bot.items().filter(isPickaxe)
  if (pickaxes.length === 0) return fail('no_pickaxe')

  const usable = pickaxes
    .filter((item) => (item.durabilityLeft ?? Infinity) > minDurability)
    .sort((a, b) => (b.durabilityLeft ?? Infinity) - (a.durabilityLeft ?? Infinity))
  const best = usable[0]
  if (!best) return fail('pickaxe_worn')

  if (ctx.bot.heldItem()?.slot !== best.slot) await ctx.bot.equip(best.slot)
  return ok(best)
}
