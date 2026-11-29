// Steps for tending one oak at the Tree spot: chop, replant, pick up drops.

import type { Pos } from '../adapter/types.ts'
import type { BotContext } from '../context.ts'
import { countItem } from './inventory.ts'
import { inReach } from './mining.ts'
import { fail, ok, type Result } from './result.ts'

export const LOG = 'oak_log'
export const SAPLING = 'oak_sapling'
const NOT_GROUND: ReadonlySet<string> = new Set(['air', 'cave_air', 'void_air', 'water', 'lava'])

// Every oak log of the tree growing at spot: a big oak spreads up to 2 blocks
// out from its trunk and grows up to about 12 blocks.
export function treeLogs (ctx: BotContext, spot: Pos): Pos[] {
  const logs: Pos[] = []
  for (let dy = 0; dy <= 12; dy++) {
    for (let dx = -2; dx <= 2; dx++) {
      for (let dz = -2; dz <= 2; dz++) {
        const p = { x: spot.x + dx, y: spot.y + dy, z: spot.z + dz }
        if (ctx.bot.blockAt(p)?.name === LOG) logs.push(p)
      }
    }
  }
  return logs
}

// Chops every log in reach, lowest first. tooHigh counts the ones left over.
export async function chopTree (ctx: BotContext, spot: Pos, signal: AbortSignal): Promise<Result<{ chopped: number, tooHigh: number }>> {
  let chopped = 0
  for (const log of treeLogs(ctx, spot).filter((p) => inReach(ctx, p))) {
    if (signal.aborted) return fail('cancelled')
    try {
      await ctx.bot.dig(log)
      chopped++
    } catch (err) {
      if (signal.aborted) return fail('cancelled')
      return fail('dig_failed', (err as Error).message)
    }
  }
  return ok({ chopped, tooHigh: treeLogs(ctx, spot).length })
}

export async function plantSapling (ctx: BotContext, spot: Pos): Promise<Result> {
  if (countItem(ctx, SAPLING) === 0) return fail('no_sapling')
  if (!inReach(ctx, spot)) return fail('out_of_reach', 'the tree spot')
  try {
    await ctx.bot.place(SAPLING, spot)
  } catch (err) {
    return fail('place_failed', (err as Error).message)
  }
  return ok()
}

// A free spot next to the tree to stand on: 2 blocks away, on solid ground,
// with room for the bot, and the tree spot in reach.
export function pickTreeStand (ctx: BotContext, spot: Pos): Pos | null {
  const offsets = [[2, 0], [-2, 0], [0, 2], [0, -2], [2, 1], [2, -1], [-2, 1], [-2, -1], [1, 2], [-1, 2], [1, -2], [-1, -2]]
  return offsets
    .map(([dx, dz]) => ({ x: spot.x + dx, y: spot.y, z: spot.z + dz }))
    .find((p) => isFree(ctx, p) && isFree(ctx, { ...p, y: p.y + 1 }) && isGround(ctx, { ...p, y: p.y - 1 })) ?? null
}

function isFree (ctx: BotContext, p: Pos): boolean {
  const name = ctx.bot.blockAt(p)?.name
  return name === 'air' || name === 'cave_air'
}

function isGround (ctx: BotContext, p: Pos): boolean {
  const name = ctx.bot.blockAt(p)?.name
  return name !== undefined && !NOT_GROUND.has(name)
}

// Walks over to each dropped item near the tree to pick it up. Items it
// can't reach safely (near the edge, in the void) stay where they are.
// Returns how many items it picked up.
export async function collectDrops (ctx: BotContext, center: Pos, radius: number, signal: AbortSignal): Promise<number> {
  const before = ctx.bot.items().reduce((n, i) => n + i.count, 0)
  for (const drop of ctx.bot.droppedItems(center, radius)) {
    if (signal.aborted) break
    try {
      await ctx.bot.goto(drop, 0, signal)
    } catch {
      // No safe path to this one. Leave it.
    }
  }
  return ctx.bot.items().reduce((n, i) => n + i.count, 0) - before
}
