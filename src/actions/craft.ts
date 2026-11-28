import type { Pos } from '../adapter/types.ts'
import type { BotContext } from '../context.ts'
import { countItem } from './inventory.ts'
import { inReach } from './mining.ts'
import { fail, ok, type Result } from './result.ts'

const TABLES: ReadonlySet<string> = new Set(['crafting_table'])

// What a stone pickaxe takes.
const STONE_PICKAXE_INGREDIENTS: Readonly<Record<string, number>> = { cobblestone: 3, stick: 2 }

// The nearest crafting table the bot can reach without walking.
export function findCraftingTableInReach (ctx: BotContext): Pos | null {
  return ctx.bot.findBlocks(TABLES, 5, 10).find((p) => inReach(ctx, p)) ?? null
}

// How many of each ingredient the inventory still lacks for a stone pickaxe.
export function missingForStonePickaxe (ctx: BotContext): Record<string, number> {
  return Object.fromEntries(Object.entries(STONE_PICKAXE_INGREDIENTS)
    .map(([name, count]) => [name, Math.max(0, count - countItem(ctx, name))]))
}

export function hasAll (missing: Record<string, number>): boolean {
  return Object.values(missing).every((n) => n === 0)
}

// Crafts a stone pickaxe at the table from what's in the inventory.
export async function craftStonePickaxe (ctx: BotContext, table: Pos): Promise<Result<void>> {
  if (!inReach(ctx, table)) return fail('out_of_reach', 'the crafting table')
  if (!hasAll(missingForStonePickaxe(ctx))) return fail('no_ingredients')
  if (ctx.bot.emptySlots() === 0) return fail('inventory_full', 'no room for the new pickaxe')
  try {
    await ctx.bot.craft('stone_pickaxe', table)
  } catch (err) {
    return fail('craft_failed', (err as Error).message)
  }
  return ok()
}
