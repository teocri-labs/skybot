import { blockCenter, distance, type Pos } from '../adapter/types.ts'
import type { BotContext } from '../context.ts'
import { fail, ok, type Result } from './result.ts'

// How far the bot can reach to mine.
export const REACH = 4.5

const SIDES: Pos[] = [
  { x: 1, y: 0, z: 0 }, { x: -1, y: 0, z: 0 },
  { x: 0, y: 1, z: 0 }, { x: 0, y: -1, z: 0 },
  { x: 0, y: 0, z: 1 }, { x: 0, y: 0, z: -1 }
]

export function inReach (ctx: BotContext, target: Pos): boolean {
  return distance(ctx.bot.eyePosition(), blockCenter(target)) <= REACH
}

export function blockNameAt (ctx: BotContext, target: Pos): string | null {
  return ctx.bot.blockAt(target)?.name ?? null
}

// The nearest block of the given kinds that has lava right next to it,
// which is what a cobblestone generator looks like.
export function findGenerator (ctx: BotContext, outputs: ReadonlySet<string>, maxDistance: number): Result<Pos> {
  const candidates = ctx.bot.findBlocks(outputs, maxDistance, 20)
  const found = candidates.find((p) => touchesLava(ctx, p) && ctx.bot.canDig(p))
  return found ? ok(found) : fail('generator_not_found')
}

function touchesLava (ctx: BotContext, p: Pos): boolean {
  return SIDES.some((s) => ctx.bot.blockAt({ x: p.x + s.x, y: p.y + s.y, z: p.z + s.z })?.name === 'lava')
}

export async function mineBlock (ctx: BotContext, target: Pos, signal: AbortSignal): Promise<Result<string>> {
  const name = blockNameAt(ctx, target)
  if (!name) return fail('area_not_loaded')
  if (!inReach(ctx, target)) return fail('out_of_reach')
  try {
    await ctx.bot.dig(target)
    return ok(name)
  } catch (err) {
    // Stopping cancels the dig, which isn't a real failure.
    if (signal.aborted) return fail('cancelled')
    return fail('dig_failed', (err as Error).message)
  }
}

export function waitForBlockChange (ctx: BotContext, target: Pos, timeoutMs: number, signal: AbortSignal): Promise<void> {
  return ctx.bot.waitForBlockChange(target, timeoutMs, signal)
}
