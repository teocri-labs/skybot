import type { Pos } from '../adapter/types.ts'
import type { BotContext } from '../context.ts'
import { fail, ok, type Result } from './result.ts'

export async function goToPlayer (ctx: BotContext, username: string, signal: AbortSignal): Promise<Result> {
  const target = ctx.bot.playerPosition(username)
  if (!target) return fail('player_not_visible')
  return walkTo(ctx, target, 1, signal)
}

// Walks to within range blocks of target, the safe way (see the adapter).
export async function walkTo (ctx: BotContext, target: Pos, range: number, signal: AbortSignal): Promise<Result> {
  try {
    await ctx.bot.goto(target, range, signal)
    return ok()
  } catch (err) {
    if (signal.aborted) return fail('cancelled')
    return fail('no_path', (err as Error).message)
  }
}
