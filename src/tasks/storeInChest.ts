import { z } from 'zod'
import { storeItems } from '../actions/chest.ts'
import { fail } from '../actions/result.ts'
import { locateChest } from './chests.ts'
import { defineTask } from './types.ts'

export const storeInChest = defineTask({
  name: 'storeInChest',
  description: 'Store everything except tools in the storage chest in reach.',
  args: z.object({}),

  async run (ctx) {
    const chest = locateChest(ctx, 'storage', 'storeInChest')
    if (!chest) return fail('chest_not_found')
    const stored = await storeItems(ctx, chest)
    if (!stored.ok) return stored
    ctx.log.emit({ type: 'items_stored', task: 'storeInChest', data: { count: stored.value, chest } })
    return { ok: true, message: stored.value > 0 ? `Stored ${stored.value} items in the chest.` : 'Nothing to store.' }
  }
})
