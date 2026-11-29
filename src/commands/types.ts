import type { z } from 'zod'
import type { BotContext } from '../context.ts'
import type { CraftTally } from '../events/craftTally.ts'
import type { TaskRunner } from '../tasks/index.ts'

export interface CommandContext {
  ctx: BotContext
  runner: TaskRunner
  // Names of all commands, for help.
  commandNames: string[]
  crafts: CraftTally
  reply (message: string): void
}

// One chat command. args turns the words after the command name into
// typed arguments, and rejects input it doesn't understand.
export interface Command<A = unknown> {
  name: string
  usage: string
  description: string
  args: z.ZodType<A, string[]>
  execute (cc: CommandContext, args: A): Promise<void>
}

export function defineCommand<A> (command: Command<A>): Command<A> {
  return command
}
