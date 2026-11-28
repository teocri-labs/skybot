import { describeFailure, type Task } from '../tasks/index.ts'
import type { CommandContext } from './types.ts'

// Starts a task through the runner (which checks the args) and explains in
// chat if it can't start.
export function startTask<A> (cc: CommandContext, task: Task<A>, args: unknown): void {
  const started = cc.runner.start(task, args)
  if (!started.ok) cc.reply(`I can't start that: ${describeFailure(started)}.`)
}
