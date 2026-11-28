import type { z } from 'zod'
import type { Failure } from '../actions/result.ts'
import type { BotContext } from '../context.ts'

// How a task ended. On failure, summary says how far it got ("after 12 blocks").
export type TaskOutcome =
  | { ok: true, message: string }
  | (Failure & { summary?: string })

// Something you can ask a running task to do between its steps, without
// stopping it. For example "store" while mining.
export type TaskRequest = 'store'

// Pending requests for the running task. take() returns true once per request.
export interface TaskInbox {
  take (request: TaskRequest): boolean
}

// A long-running behaviour. The name, description and args schema are also
// the menu a future AI planner would pick from.
export interface Task<A = unknown> {
  name: string
  description: string
  args: z.ZodType<A>
  // Requests this task handles while it runs.
  accepts?: readonly TaskRequest[]
  // Must check signal between steps and return soon after it aborts.
  run (ctx: BotContext, args: A, signal: AbortSignal, inbox: TaskInbox): Promise<TaskOutcome>
}

export function defineTask<A> (task: Task<A>): Task<A> {
  return task
}
