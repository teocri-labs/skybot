// Mines a cobblestone generator over and over.
//
// The generator comes from base.json if it's set there and in reach.
// Otherwise the bot looks nearby for a cobblestone block with lava beside it.

import { z } from 'zod'
import type { Pos } from '../adapter/types.ts'
import { equipBestPickaxe } from '../actions/inventory.ts'
import { blockNameAt, findGenerator, inReach, mineBlock, waitForBlockChange } from '../actions/mining.ts'
import { fail } from '../actions/result.ts'
import { healthAbove, roomFor, runGuards, withinReachOf } from './guards.ts'
import { defineTask, type TaskOutcome } from './types.ts'

// What a generator can make. Lava flowing onto water makes stone instead.
const OUTPUTS: ReadonlySet<string> = new Set(['cobblestone', 'stone'])
const SEARCH_RADIUS = 4
// Stop before the pickaxe gets this low, so it never actually breaks.
const MIN_PICKAXE_DURABILITY = 10
const GENERATOR_TIMEOUT_MS = 30_000
const RECHECK_MS = 1000
const MIN_HEALTH = 6

type State = 'locate' | 'prepare' | 'waitForBlock' | 'mine'

// Plain data, so progress could be saved and resumed later.
export interface MineCobbleProgress {
  state: State
  spot: Pos | null
  mined: number
  lastMinedAt: number
}

export const mineCobble = defineTask({
  name: 'mineCobble',
  description: 'Mine a cobblestone generator next to the bot until stopped or something needs attention.',
  args: z.object({}),

  async run (ctx, _args, signal): Promise<TaskOutcome> {
    const progress: MineCobbleProgress = { state: 'locate', spot: null, mined: 0, lastMinedAt: Date.now() }
    const summary = () => `after ${progress.mined} blocks`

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
          const { x, y, z } = progress.spot
          ctx.bot.chat(`Found the generator at ${x} ${y} ${z}. Mining!`)
          progress.state = 'prepare'
          break
        }

        case 'prepare': {
          const spot = progress.spot!
          const failure = runGuards(ctx, [healthAbove(MIN_HEALTH), withinReachOf(spot), roomFor('cobblestone')])
          if (failure) return { ...failure, summary: summary() }

          const pickaxe = await equipBestPickaxe(ctx, MIN_PICKAXE_DURABILITY)
          if (!pickaxe.ok) return { ...pickaxe, summary: summary() }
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
