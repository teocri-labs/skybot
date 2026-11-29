// Pickaxe craft: a stone pickaxe from 3 cobblestone and 2 sticks, making the
// sticks from planks and the planks from a log when needed. It crafts only
// the minimum, so leftover sticks and planks get used up first.

import type { ChestSession } from '../adapter/botAdapter.ts'
import type { Pos } from '../adapter/types.ts'
import type { BotContext } from '../context.ts'
import { inReach } from './mining.ts'
import { fail, ok, type Result } from './result.ts'

const TABLES: ReadonlySet<string> = new Set(['crafting_table'])
const isPlanks = (name: string) => name.endsWith('_planks')
const isLog = (name: string) => name.endsWith('_log')

// The nearest crafting table the bot can reach without walking.
export function findCraftingTableInReach (ctx: BotContext): Pos | null {
  return ctx.bot.findBlocks(TABLES, 5, 10).find((p) => inReach(ctx, p)) ?? null
}

interface Counts { cobblestone: number, sticks: number, planks: number, logs: number }

function countInInventory (ctx: BotContext): Counts {
  const counts: Counts = { cobblestone: 0, sticks: 0, planks: 0, logs: 0 }
  for (const item of ctx.bot.items()) {
    if (item.name === 'cobblestone') counts.cobblestone += item.count
    else if (item.name === 'stick') counts.sticks += item.count
    else if (isPlanks(item.name)) counts.planks += item.count
    else if (isLog(item.name)) counts.logs += item.count
  }
  return counts
}

// What's still missing, preferring leftovers: sticks, else 2 planks, else a log.
function shortfall (c: Counts): { cobblestone: number, sticks: number, planks: number, logs: number } {
  const sticks = Math.max(0, 2 - c.sticks)
  const planks = sticks > 0 ? Math.max(0, 2 - c.planks) : 0
  const logs = planks > 0 ? Math.max(0, 1 - c.logs) : 0
  return { cobblestone: Math.max(0, 3 - c.cobblestone), sticks, planks, logs }
}

export function hasIngredientsForStonePickaxe (ctx: BotContext): boolean {
  const s = shortfall(countInInventory(ctx))
  return s.cobblestone === 0 && s.logs === 0
}

// Takes what the inventory lacks from an open chest: cobblestone, then sticks,
// then planks, then a log, stopping as soon as there's enough.
export async function takeIngredientsForStonePickaxe (ctx: BotContext, chest: ChestSession): Promise<void> {
  const take = async (matches: (name: string) => boolean, count: number) => {
    let left = count
    for (const name of new Set(chest.items().filter((i) => matches(i.name)).map((i) => i.name))) {
      if (left <= 0) break
      left -= await chest.withdraw(name, left)
    }
  }
  let s = shortfall(countInInventory(ctx))
  if (s.cobblestone > 0) await take((n) => n === 'cobblestone', s.cobblestone)
  if (s.sticks > 0) await take((n) => n === 'stick', s.sticks)
  s = shortfall(countInInventory(ctx))
  if (s.planks > 0) await take(isPlanks, s.planks)
  s = shortfall(countInInventory(ctx))
  if (s.logs > 0) await take(isLog, s.logs)
}

// Crafts a stone pickaxe at the table from what's in the inventory, making
// planks and sticks first if needed. Each craft is logged with what it used.
export async function craftStonePickaxe (ctx: BotContext, table: Pos, task: string): Promise<Result<void>> {
  if (!inReach(ctx, table)) return fail('out_of_reach', 'the crafting table')
  if (!hasIngredientsForStonePickaxe(ctx)) return fail('no_ingredients')

  const c = countInInventory(ctx)
  if (c.sticks < 2) {
    if (c.planks < 2) {
      const log = ctx.bot.items().find((i) => isLog(i.name))!
      // A stripped log makes the same planks as the plain one.
      const planks = await craftOne(ctx, log.name.replace(/^stripped_/, '').replace(/_log$/, '_planks'), table, task)
      if (!planks.ok) return planks
    }
    const sticks = await craftOne(ctx, 'stick', table, task)
    if (!sticks.ok) return sticks
  }
  return craftOne(ctx, 'stone_pickaxe', table, task)
}

async function craftOne (ctx: BotContext, name: string, table: Pos, task: string): Promise<Result<void>> {
  if (ctx.bot.emptySlots() === 0) return fail('inventory_full', `no room to craft ${name}`)
  const before = tally(ctx)
  try {
    await ctx.bot.craft(name, table)
  } catch (err) {
    return fail('craft_failed', `${name}: ${(err as Error).message}`)
  }
  const after = tally(ctx)
  const made: Record<string, number> = {}
  const used: Record<string, number> = {}
  for (const item of new Set([...before.keys(), ...after.keys()])) {
    const delta = (after.get(item) ?? 0) - (before.get(item) ?? 0)
    if (delta > 0) made[item] = delta
    if (delta < 0) used[item] = -delta
  }
  ctx.log.emit({ type: 'crafted', task, data: { made, used, table } })
  return ok()
}

function tally (ctx: BotContext): Map<string, number> {
  const counts = new Map<string, number>()
  for (const item of ctx.bot.items()) counts.set(item.name, (counts.get(item.name) ?? 0) + item.count)
  return counts
}
