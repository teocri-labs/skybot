// The one way every task stops: stop moving and digging, log why, say it in chat.

import type { BotContext } from '../context.ts'
import { describeFailure, type Failure } from './result.ts'

export function halt (ctx: BotContext, failure: Failure, task?: string, summary?: string): void {
  ctx.bot.stopDigging()
  ctx.bot.stopMoving()
  ctx.bot.clearControls()

  ctx.log.emit({
    type: 'halted',
    ...(task ? { task } : {}),
    data: failure.detail ? { reason: failure.reason, detail: failure.detail } : { reason: failure.reason }
  })

  const prefix = summary ? `Stopped (${summary})` : 'Stopped'
  ctx.bot.chat(failure.reason === 'cancelled' ? `${prefix}.` : `${prefix}: ${describeFailure(failure)}.`)
}
