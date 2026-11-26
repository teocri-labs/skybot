// Safety checks that tasks run between steps. A failed guard means halt.

import type { Pos } from '../adapter/types.ts'
import { hasRoomFor } from '../actions/inventory.ts'
import { inReach } from '../actions/mining.ts'
import { fail, type Failure } from '../actions/result.ts'
import type { BotContext } from '../context.ts'

export type Guard = (ctx: BotContext) => Failure | null

export function runGuards (ctx: BotContext, guards: Guard[]): Failure | null {
  for (const guard of guards) {
    const failure = guard(ctx)
    if (failure) return failure
  }
  return null
}

export const healthAbove = (min: number): Guard => (ctx) =>
  ctx.bot.health() <= min ? fail('low_health', `${Math.round(ctx.bot.health())}/20`) : null

export const withinReachOf = (target: Pos): Guard => (ctx) =>
  inReach(ctx, target) ? null : fail('out_of_reach', 'someone moved me away from the generator')

export const roomFor = (item: string): Guard => (ctx) =>
  hasRoomFor(ctx, item) ? null : fail('inventory_full')
