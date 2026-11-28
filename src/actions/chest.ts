import type { ChestSession } from '../adapter/botAdapter.ts'
import type { InventoryItem, Pos } from '../adapter/types.ts'
import type { BotContext } from '../context.ts'
import { isPickaxe } from './inventory.ts'
import { inReach } from './mining.ts'
import { fail, ok, type Result } from './result.ts'

const CONTAINERS: ReadonlySet<string> = new Set(['chest', 'trapped_chest', 'barrel'])

// The nearest chest or barrel the bot can reach without walking.
export function findChestInReach (ctx: BotContext): Pos | null {
  return ctx.bot.findBlocks(CONTAINERS, 5, 10).find((p) => inReach(ctx, p)) ?? null
}

export function isContainerAt (ctx: BotContext, pos: Pos): boolean {
  const name = ctx.bot.blockAt(pos)?.name
  return name !== undefined && CONTAINERS.has(name)
}

// Items the bot holds on to instead of storing: anything with durability,
// like pickaxes and other tools.
function keeps (item: InventoryItem): boolean {
  return item.durabilityLeft !== null
}

// Opens the chest, runs fn, and always closes it again.
export async function withChest<T> (ctx: BotContext, pos: Pos, fn: (chest: ChestSession) => Promise<Result<T>>): Promise<Result<T>> {
  if (!inReach(ctx, pos)) return fail('out_of_reach', 'the chest')
  let chest: ChestSession
  try {
    chest = await ctx.bot.openChest(pos)
  } catch (err) {
    return fail('chest_unavailable', (err as Error).message)
  }
  try {
    return await fn(chest)
  } finally {
    chest.close()
  }
}

// The steps below work on a chest that's already open, so one visit can do several.

// Puts everything except tools into the chest. Fails with chest_full if
// anything is left over.
export async function storeInto (ctx: BotContext, chest: ChestSession): Promise<Result<number>> {
  const names = [...new Set(ctx.bot.items().filter((item) => !keeps(item)).map((item) => item.name))]
  let stored = 0
  for (const name of names) stored += await chest.depositAll(name)

  const leftOver = ctx.bot.items().filter((item) => !keeps(item)).reduce((sum, item) => sum + item.count, 0)
  if (leftOver > 0) return fail('chest_full', `stored ${stored}, ${leftOver} still in my inventory`)
  return ok(stored)
}

// Puts pickaxes with minDurability uses or fewer back, so you can repair or
// reuse them. If the chest is full they stay in the inventory, which is fine.
export async function returnWornPickaxes (ctx: BotContext, chest: ChestSession, minDurability: number): Promise<void> {
  for (const worn of ctx.bot.items().filter((item) => isPickaxe(item) && (item.durabilityLeft ?? 0) <= minDurability)) {
    await chest.depositSlot(worn.slot)
  }
}

// Takes the chest's best pickaxe with more than minDurability uses left.
// no_spare_pickaxe if there isn't one.
export async function takeBestPickaxe (chest: ChestSession, minDurability: number): Promise<Result<number>> {
  const best = chest.items()
    .filter((item) => isPickaxe(item) && (item.durabilityLeft ?? Infinity) > minDurability)
    .sort((a, b) => (b.durabilityLeft ?? Infinity) - (a.durabilityLeft ?? Infinity))[0]
  if (!best) return fail('no_spare_pickaxe')
  if (!await chest.withdrawSlot(best.slot)) return fail('inventory_full', 'no room to take a pickaxe')
  return ok(best.durabilityLeft ?? Infinity)
}

// Takes up to the given number of each item, as far as the chest has them.
export async function takeItems (chest: ChestSession, wants: Record<string, number>): Promise<void> {
  for (const [name, count] of Object.entries(wants)) {
    if (count > 0) await chest.withdraw(name, count)
  }
}

export function storeItems (ctx: BotContext, pos: Pos): Promise<Result<number>> {
  return withChest(ctx, pos, (chest) => storeInto(ctx, chest))
}
