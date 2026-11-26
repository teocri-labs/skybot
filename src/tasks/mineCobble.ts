// Mines a cobblestone generator over and over, using a chest in reach to
// store what it mines and to swap worn pickaxes for fresh ones.
//
// The generator and chests come from base.json if they're set there and in
// reach. Otherwise the bot looks next to itself: a cobblestone block with lava
// beside it, and the nearest chest or barrel. One chest can do both jobs.
// Without a chest it still mines, and stops when it's full or out of pickaxes.

import { z } from 'zod'
import type { Pos } from '../adapter/types.ts'
import { findChestInReach, isContainerAt, storeItems, swapPickaxe } from '../actions/chest.ts'
import { equipBestPickaxe, hasRoomFor } from '../actions/inventory.ts'
import { blockNameAt, findGenerator, inReach, mineBlock, waitForBlockChange } from '../actions/mining.ts'
import { fail } from '../actions/result.ts'
import type { BotContext } from '../context.ts'
import { healthAbove, runGuards, withinReachOf } from './guards.ts'
import { defineTask, type TaskOutcome } from './types.ts'

// What a generator can make. Lava flowing onto water makes stone instead.
const OUTPUTS: ReadonlySet<string> = new Set(['cobblestone', 'stone'])
const SEARCH_RADIUS = 4
// Swap a pickaxe out at this many uses left, so it never actually breaks.
const MIN_PICKAXE_DURABILITY = 10
const GENERATOR_TIMEOUT_MS = 30_000
const RECHECK_MS = 1000
const MIN_HEALTH = 6

type State = 'locate' | 'prepare' | 'store' | 'swapPickaxe' | 'waitForBlock' | 'mine'

// Plain data, so progress could be saved and resumed later.
export interface MineCobbleProgress {
  state: State
  spot: Pos | null
  storageChest: Pos | null
  toolChest: Pos | null
  mined: number
  stored: number
  lastMinedAt: number
}

export const mineCobble = defineTask({
  name: 'mineCobble',
  description: 'Mine a cobblestone generator next to the bot until stopped, storing the cobble and swapping pickaxes with a chest in reach.',
  args: z.object({}),

  async run (ctx, _args, signal): Promise<TaskOutcome> {
    const progress: MineCobbleProgress = {
      state: 'locate', spot: null, storageChest: null, toolChest: null, mined: 0, stored: 0, lastMinedAt: Date.now()
    }
    const summary = () => `after ${progress.mined} blocks` + (progress.stored ? `, ${progress.stored} items stored` : '')

    while (true) {
      if (signal.aborted) return { ...fail('cancelled'), summary: summary() }

      switch (progress.state) {
        case 'locate': {
          const fromLayout = ctx.layout.generator
          if (fromLayout && inReach(ctx, fromLayout)) {
            progress.spot = fromLayout
            ctx.log.emit({ type: 'generator_found', task: 'mineCobble', data: { pos: fromLayout, source: 'layout' } })
          } else {
            const found = findGenerator(ctx, OUTPUTS, SEARCH_RADIUS)
            if (!found.ok) return found
            progress.spot = found.value
            ctx.log.emit({ type: 'generator_found', task: 'mineCobble', data: { pos: found.value, source: 'search' } })
          }
          progress.storageChest = locateChest(ctx, 'storage', ctx.layout.chests?.storage)
          progress.toolChest = locateChest(ctx, 'tools', ctx.layout.chests?.tools) ?? progress.storageChest

          const { x, y, z } = progress.spot
          ctx.bot.chat(`Found the generator at ${x} ${y} ${z}. ` + (progress.storageChest
            ? 'I\'ll use the chest next to me for cobble and pickaxes. Mining!'
            : 'There\'s no chest in reach, so I\'ll stop when I\'m full. Mining!'))
          progress.state = 'prepare'
          break
        }

        case 'prepare': {
          const failure = runGuards(ctx, [healthAbove(MIN_HEALTH), withinReachOf(progress.spot!)])
          if (failure) return { ...failure, summary: summary() }

          if (!hasRoomFor(ctx, 'cobblestone')) {
            if (!progress.storageChest) return { ...fail('inventory_full'), summary: summary() }
            progress.state = 'store'
            break
          }

          const pickaxe = await equipBestPickaxe(ctx, MIN_PICKAXE_DURABILITY)
          if (!pickaxe.ok) {
            if (!progress.toolChest) return { ...pickaxe, summary: summary() }
            progress.state = 'swapPickaxe'
            break
          }
          progress.state = 'waitForBlock'
          break
        }

        case 'store': {
          const chest = progress.storageChest!
          const stored = await storeItems(ctx, chest)
          if (!stored.ok) return { ...stored, summary: summary() }
          progress.stored += stored.value
          ctx.log.emit({ type: 'items_stored', task: 'mineCobble', data: { count: stored.value, chest } })
          progress.state = 'prepare'
          break
        }

        case 'swapPickaxe': {
          const chest = progress.toolChest!
          const swapped = await swapPickaxe(ctx, chest, MIN_PICKAXE_DURABILITY)
          if (!swapped.ok) return { ...swapped, summary: summary() }
          ctx.log.emit({ type: 'pickaxe_swapped', task: 'mineCobble', data: { durabilityLeft: Number.isFinite(swapped.value) ? swapped.value : null, chest } })

          // Equip right away: if the new pickaxe still isn't usable, stop
          // instead of swapping back and forth.
          const pickaxe = await equipBestPickaxe(ctx, MIN_PICKAXE_DURABILITY)
          if (!pickaxe.ok) return { ...pickaxe, summary: summary() }
          ctx.bot.chat('Swapped in a fresh pickaxe from the chest.')
          progress.state = 'waitForBlock'
          break
        }

        case 'waitForBlock': {
          const name = blockNameAt(ctx, progress.spot!)
          if (name && OUTPUTS.has(name)) {
            progress.state = 'mine'
            break
          }
          if (Date.now() - progress.lastMinedAt > GENERATOR_TIMEOUT_MS) {
            return { ...fail('generator_idle'), summary: summary() }
          }
          await waitForBlockChange(ctx, progress.spot!, RECHECK_MS, signal)
          break
        }

        case 'mine': {
          const mined = await mineBlock(ctx, progress.spot!, signal)
          if (!mined.ok) return { ...mined, summary: summary() }
          progress.mined++
          progress.lastMinedAt = Date.now()
          ctx.log.emit({ type: 'block_mined', task: 'mineCobble', data: { block: mined.value, total: progress.mined } })
          progress.state = 'prepare'
          break
        }
      }
    }
  }
})

// A chest from base.json if it's there and in reach, else the nearest one in reach.
function locateChest (ctx: BotContext, role: 'storage' | 'tools', fromLayout: Pos | undefined): Pos | null {
  if (fromLayout && inReach(ctx, fromLayout) && isContainerAt(ctx, fromLayout)) {
    ctx.log.emit({ type: 'chest_found', task: 'mineCobble', data: { pos: fromLayout, role, source: 'layout' } })
    return fromLayout
  }
  if (role === 'tools') return null
  const found = findChestInReach(ctx)
  if (found) ctx.log.emit({ type: 'chest_found', task: 'mineCobble', data: { pos: found, role, source: 'search' } })
  return found
}
