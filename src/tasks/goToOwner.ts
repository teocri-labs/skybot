import { z } from 'zod'
import { goToPlayer } from '../actions/movement.ts'
import { defineTask } from './types.ts'

export const goToOwner = defineTask({
  name: 'goToOwner',
  description: 'Walk to the owner without digging, placing blocks or jumping gaps.',
  args: z.object({}),

  async run (ctx, _args, signal) {
    ctx.bot.chat('On my way.')
    const result = await goToPlayer(ctx, ctx.config.owner, signal)
    return result.ok ? { ok: true, message: 'Here!' } : result
  }
})
