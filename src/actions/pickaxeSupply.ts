// Gets the bot a usable pickaxe: the best one it holds, else a Pickaxe swap
// from the Tools chest, else a Pickaxe craft at the Crafting table. Every
// chest visit also Stores, so the cobble for crafting ends up in the chest.
// When the Storage chest is also the Tools chest, that's all one visit.

import type { Pos } from '../adapter/types.ts'
import { posKey } from '../adapter/types.ts'
import type { BotContext } from '../context.ts'
import { returnWornPickaxes, storeInto, takeBestPickaxe, takeItems, withChest } from './chest.ts'
import { craftStonePickaxe, hasAll, missingForStonePickaxe } from './craft.ts'
import { equipBestPickaxe } from './inventory.ts'
import { fail, ok, type Result } from './result.ts'

export interface SupplyPlaces {
  storageChest: Pos | null
  toolChest: Pos | null
  craftingTable: Pos | null
}

export type PickaxeSource = 'held' | 'swapped' | 'crafted'

export interface Supplied {
  // no_spare_pickaxe means "nothing yet, try again later". Without a chest or
  // crafting table you get no_pickaxe or pickaxe_worn instead.
  pickaxe: Result<PickaxeSource>
  // Items stored on the way, also when no pickaxe turned up.
  stored: number
}

// Never lets a pickaxe go below minDurability uses: worn ones go back to the chest.
export async function ensurePickaxe (ctx: BotContext, places: SupplyPlaces, minDurability: number, task: string): Promise<Supplied> {
  const held = await equipBestPickaxe(ctx, minDurability)
  if (held.ok) return { pickaxe: ok('held'), stored: 0 }

  const { storageChest, toolChest, craftingTable } = places
  if (!toolChest && !craftingTable) return { pickaxe: held, stored: 0 }

  let stored = 0
  const same = storageChest !== null && toolChest !== null && posKey(storageChest) === posKey(toolChest)
  const store = async (chest: Parameters<typeof storeInto>[1], pos: Pos): Promise<Result<void>> => {
    const result = await storeInto(ctx, chest)
    if (!result.ok) return result
    stored += result.value
    ctx.log.emit({ type: 'items_stored', task, data: { count: result.value, chest: pos } })
    return ok()
  }
  const done = (pickaxe: Result<PickaxeSource>): Supplied => ({ pickaxe, stored })

  // Store first, so the cobble for a new pickaxe is in the chest.
  if (storageChest && !same) {
    const visit = await withChest(ctx, storageChest, (chest) => store(chest, storageChest))
    if (!visit.ok) return done(visit)
  }

  // Pickaxe swap. In a shared chest, also take what a craft would need.
  if (toolChest) {
    const visit = await withChest(ctx, toolChest, async (chest): Promise<Result<boolean>> => {
      if (same) {
        const s = await store(chest, toolChest)
        if (!s.ok) return s
      }
      await returnWornPickaxes(ctx, chest, minDurability)
      const taken = await takeBestPickaxe(chest, minDurability)
      if (taken.ok) {
        ctx.log.emit({ type: 'pickaxe_swapped', task, data: { durabilityLeft: Number.isFinite(taken.value) ? taken.value : null, chest: toolChest } })
        return ok(true)
      }
      if (taken.reason !== 'no_spare_pickaxe') return taken
      if (same && craftingTable) await takeItems(chest, missingForStonePickaxe(ctx))
      return ok(false)
    })
    if (!visit.ok) return done(visit)
    if (visit.value) return done(await equip(ctx, minDurability, 'swapped'))
  }

  // Pickaxe craft.
  if (!craftingTable) return done(fail('no_spare_pickaxe'))
  const missing = missingForStonePickaxe(ctx)
  if (!hasAll(missing) && storageChest && !same) {
    const visit = await withChest(ctx, storageChest, async (chest) => { await takeItems(chest, missing); return ok() })
    if (!visit.ok) return done(visit)
  }
  const crafted = await craftStonePickaxe(ctx, craftingTable)
  if (!crafted.ok) return done(crafted.reason === 'no_ingredients' ? fail('no_spare_pickaxe') : crafted)
  ctx.log.emit({ type: 'pickaxe_crafted', task, data: { item: 'stone_pickaxe', table: craftingTable } })
  return done(await equip(ctx, minDurability, 'crafted'))
}

// Equip right away: if the new pickaxe still isn't usable, stop instead of
// swapping back and forth.
async function equip (ctx: BotContext, minDurability: number, source: PickaxeSource): Promise<Result<PickaxeSource>> {
  const pickaxe = await equipBestPickaxe(ctx, minDurability)
  return pickaxe.ok ? ok(source) : pickaxe
}
