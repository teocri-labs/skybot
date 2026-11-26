import type { BotContext } from '../context.ts'
import { fail, ok, type Result } from './result.ts'

export async function goToPlayer (ctx: BotContext, username: string, signal: AbortSignal): Promise<Result> {
  const target = ctx.bot.playerPosition(username)
  if (!target) return fail('player_not_visible')
  try {
    await ctx.bot.goto(target, 1, signal)
    return ok()
  } catch (err) {
    if (signal.aborted) return fail('cancelled')
    return fail('no_path', (err as Error).message)
  }
}
