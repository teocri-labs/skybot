import type { Pos } from '../adapter/types.ts'
import { findChestInReach, isContainerAt } from '../actions/chest.ts'
import { inReach } from '../actions/mining.ts'
import type { BotContext } from '../context.ts'

// The storage or tools chest from base.json if it's there and in reach.
// Otherwise the nearest chest in reach for storage, and none for tools
// (callers fall back to the storage chest).
export function locateChest (ctx: BotContext, role: 'storage' | 'tools', task: string): Pos | null {
  const fromLayout = role === 'storage' ? ctx.layout.chests?.storage : ctx.layout.chests?.tools
  if (fromLayout && inReach(ctx, fromLayout) && isContainerAt(ctx, fromLayout)) {
    ctx.log.emit({ type: 'chest_found', task, data: { pos: fromLayout, role, source: 'layout' } })
    return fromLayout
  }
  if (role === 'tools') return null
  const found = findChestInReach(ctx)
  if (found) ctx.log.emit({ type: 'chest_found', task, data: { pos: found, role, source: 'search' } })
  return found
}
