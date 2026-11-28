import type { Pos } from '../adapter/types.ts'
import type { BotContext } from '../context.ts'
import { withdrawItems } from './chest.ts'
import { countItem } from './inventory.ts'
import { inReach } from './mining.ts'
import { fail, ok, type Result } from './result.ts'

const TABLES: ReadonlySet<string> = new Set(['crafting_table'])

// What a stone pickaxe takes.
export const STONE_PICKAXE_INGREDIENTS: Readonly<Record<string, number>> = { cobblestone: 3, stick: 2 }

// The nearest crafting table the bot can reach without walking.
export function findCraftingTableInReach (ctx: BotContext): Pos | null {
  return ctx.bot.findBlocks(TABLES, 5, 10).find((p) => inReach(ctx, p)) ?? null
}

function missing (ctx: BotContext): Record<string, number> {
  return Object.fromEntries(Object.entries(STONE_PICKAXE_INGREDIENTS)
    .map(([name, count]) => [name, Math.max(0, count - countItem(ctx, name))]))
}

// Crafts a stone pickaxe at the table. Takes whatever ingredients the
// inventory lacks from the chest first, if there is one.
// no_ingredients means there isn't enough in the inventory and chest together.
export async function craftStonePickaxe (ctx: BotContext, table: Pos, chest: Pos | null): Promise<Result<void>> {
  if (!inReach(ctx, table)) return fail('out_of_reach', 'the crafting table')

  const short = missing(ctx)
  if (chest && Object.values(short).some((n) => n > 0)) {
    const withdrawn = await withdrawItems(ctx, chest, short)
    if (!withdrawn.ok) return withdrawn
  }
  if (Object.values(missing(ctx)).some((n) => n > 0)) return fail('no_ingredients')
  if (ctx.bot.emptySlots() === 0) return fail('inventory_full', 'no room for the new pickaxe')

  try {
    await ctx.bot.craft('stone_pickaxe', table)
  } catch (err) {
    return fail('craft_failed', (err as Error).message)
  }
  return ok()
}
