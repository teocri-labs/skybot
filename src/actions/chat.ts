import type { BotContext } from '../context.ts'

// Commands and server commands both go through chat. The bot must be op for
// server commands to work.
export async function runServerCommands (ctx: BotContext, commands: string[], delayMs: number, signal: AbortSignal): Promise<boolean> {
  for (const command of commands) {
    if (signal.aborted) return false
    ctx.bot.chat(command)
    await sleep(delayMs)
  }
  return true
}

function sleep (ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}
