// Owns the one active task. Commands (and later an AI planner) start and stop
// tasks only through here, so guards and halt always apply.

import { halt } from '../actions/halt.ts'
import { fail, ok, type Result } from '../actions/result.ts'
import type { BotContext } from '../context.ts'
import type { Task } from './types.ts'

interface Running {
  task: Task<any>
  controller: AbortController
  done: Promise<void>
}

export class TaskRunner {
  private readonly ctx: BotContext
  private running: Running | null = null
  private progressNote: string | null = null

  constructor (ctx: BotContext) {
    this.ctx = ctx
    // Keep a short progress note from the running task's events, for "status".
    ctx.log.subscribe((event) => {
      if (event.type === 'block_mined' && event.task === this.current) {
        this.progressNote = `${event.data.total} blocks mined`
      }
    })
  }

  get current (): string | null {
    return this.running?.task.name ?? null
  }

  get progress (): string | null {
    return this.running ? this.progressNote : null
  }

  // Starts a task. Refuses if another one is running. The returned promise
  // resolves when the task has ended (tests wait on it, commands don't).
  start<A> (task: Task<A>, rawArgs: unknown): Result<Promise<void>> {
    if (this.running) return fail('busy', this.running.task.name)

    const parsed = task.args.safeParse(rawArgs)
    if (!parsed.success) return fail('invalid_args', parsed.error.issues[0]?.message)

    const controller = new AbortController()
    this.progressNote = null
    const running: Running = { task, controller, done: Promise.resolve() }
    this.running = running
    running.done = this.execute(task, parsed.data, controller)
    return ok(running.done)
  }

  // Stops the running task. Returns false if nothing was running.
  async stop (): Promise<boolean> {
    if (!this.running) return false
    const { controller, done } = this.running
    controller.abort()
    await done
    return true
  }

  private async execute<A> (task: Task<A>, args: A, controller: AbortController): Promise<void> {
    const { ctx } = this
    ctx.log.emit({ type: 'task_started', task: task.name, data: { args } })
    try {
      const outcome = await task.run(ctx, args, controller.signal)
      if (outcome.ok) {
        ctx.log.emit({ type: 'task_finished', task: task.name, data: { summary: outcome.message } })
        ctx.bot.chat(outcome.message)
      } else {
        halt(ctx, outcome, task.name, outcome.summary)
      }
    } catch (err) {
      // A thrown error is a bug, but the bot still has to stop safely.
      console.error(err)
      halt(ctx, fail('unexpected_error', (err as Error).message), task.name)
    } finally {
      this.running = null
    }
  }
}
