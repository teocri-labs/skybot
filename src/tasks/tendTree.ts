// Tends one oak at the Tree spot, over and over: wait for the sapling to
// grow, chop every log in reach, let the leaves decay, pick up the drops,
// store them, and replant.
//
// The bot walks to the tree's Stand spot first (the one from "tree-stand",
// or a free spot next to the tree), the same safe way as "come". It stores in
// the storage chest from base.json, or a chest in reach of where it stands.
// Without a chest it keeps everything and stops when it's full.

import { z } from 'zod'
import type { Pos } from '../adapter/types.ts'
import { findChestInReach, storeInto, withChest } from '../actions/chest.ts'
import { countItem, hasRoomFor } from '../actions/inventory.ts'
import { inReach } from '../actions/mining.ts'
import { walkTo } from '../actions/movement.ts'
import { fail, ok, type Failure, type Result } from '../actions/result.ts'
import { chopTree, collectDrops, LOG, pickTreeStand, plantSapling, SAPLING } from '../actions/tree.ts'
import { pause } from '../actions/wait.ts'
import type { BotContext } from '../context.ts'
import { healthAbove, runGuards } from './guards.ts'
import { defineTask, type TaskOutcome } from './types.ts'

const MIN_HEALTH = 6
const DROP_RADIUS = 6
const TASK = 'tendTree'

type State = 'check' | 'chop' | 'collect' | 'store' | 'plant' | 'waitForGrowth'

export const tendTree = defineTask({
  name: TASK,
  description: 'Tend the oak at the tree spot: wait for it to grow, chop it, collect and store the logs and saplings, replant. Repeats until stopped.',
  args: z.object({
    // How often to look at the sapling, and how long the leaves get to decay.
    growCheckMs: z.number().int().positive().default(5_000),
    leafDecayMs: z.number().int().positive().default(60_000)
  }),

  async run (ctx, args, signal): Promise<TaskOutcome> {
    const spot = ctx.layout.treeSpot
    if (!spot) return fail('tree_spot_missing')
    const stand = ctx.layout.treeStand ?? pickTreeStand(ctx, spot)
    if (!stand) return fail('no_stand_spot')

    let trees = 0
    let logs = 0
    let waiting = false
    let fetchedSapling = false
    const halt = (failure: Failure): TaskOutcome => ({ ...failure, summary: `after ${trees} trees, ${logs} logs` })
    const goToStand = async (): Promise<Result> => {
      const walked = await walkTo(ctx, stand, 0, signal)
      if (!walked.ok) return walked
      return inReach(ctx, spot) ? ok() : fail('out_of_reach', 'the tree spot')
    }

    const atStand = await goToStand()
    if (!atStand.ok) return halt(atStand)
    const chest = ctx.layout.chests?.storage ?? findChestInReach(ctx)
    ctx.bot.chat('Tending the tree. ' + (chest
      ? 'I\'ll store the logs and saplings in the chest.'
      : 'There\'s no chest, so I\'ll stop when I\'m full.'))

    let state: State = 'check'
    while (true) {
      if (signal.aborted) return halt(fail('cancelled'))
      const failure = runGuards(ctx, [healthAbove(MIN_HEALTH)])
      if (failure) return halt(failure)

      switch (state) {
        case 'check': {
          const name = ctx.bot.blockAt(spot)?.name
          if (name === LOG) state = 'chop'
          else if (name === SAPLING) state = 'waitForGrowth'
          else state = 'plant'
          break
        }

        case 'waitForGrowth': {
          if (!waiting) {
            waiting = true
            ctx.bot.chat('Waiting for the tree to grow.')
          }
          await ctx.bot.waitForBlockChange(spot, args.growCheckMs, signal)
          if (ctx.bot.blockAt(spot)?.name !== SAPLING) {
            waiting = false
            state = 'check'
          }
          break
        }

        case 'chop': {
          if (!hasRoomFor(ctx, LOG)) {
            if (!chest) return halt(fail('inventory_full'))
            state = 'store'
            break
          }
          const chopped = await chopTree(ctx, spot, signal)
          if (!chopped.ok) return halt(chopped)
          trees++
          logs += chopped.value.chopped
          ctx.log.emit({ type: 'tree_chopped', task: TASK, data: { logs: chopped.value.chopped, tooHigh: chopped.value.tooHigh } })
          if (chopped.value.tooHigh > 0) ctx.bot.chat(`${chopped.value.tooHigh} logs are too high for me to reach. I'll leave them.`)
          ctx.bot.chat(`Chopped ${chopped.value.chopped} logs. Waiting for the leaves to drop saplings.`)
          await pause(args.leafDecayMs, signal)
          state = 'collect'
          break
        }

        case 'collect': {
          const count = await collectDrops(ctx, spot, DROP_RADIUS, signal)
          if (signal.aborted) break
          ctx.log.emit({ type: 'drops_collected', task: TASK, data: { count } })
          const back = await goToStand()
          if (!back.ok) return halt(back)
          state = chest ? 'store' : 'plant'
          break
        }

        case 'store': {
          const stored = await storeAndKeepSapling(ctx, chest!, signal)
          if (!stored.ok) return halt(stored)
          const back = await goToStand()
          if (!back.ok) return halt(back)
          state = 'check'
          break
        }

        case 'plant': {
          if (ctx.bot.blockAt(spot)?.name !== 'air') {
            state = 'check'
            break
          }
          if (countItem(ctx, SAPLING) === 0 && chest && !fetchedSapling) {
            // Fetch one from the chest, then come back to plant.
            fetchedSapling = true
            state = 'store'
            break
          }
          fetchedSapling = false
          const planted = await plantSapling(ctx, spot)
          if (!planted.ok) return halt(planted)
          ctx.log.emit({ type: 'sapling_planted', task: TASK, data: { pos: spot } })
          state = 'waitForGrowth'
          break
        }
      }
    }
  }
})

// Walks to the chest if needed, stores everything except tools, and takes
// one sapling back for replanting.
async function storeAndKeepSapling (ctx: BotContext, chest: Pos, signal: AbortSignal): Promise<Result> {
  if (!inReach(ctx, chest)) {
    const walked = await walkTo(ctx, chest, 2, signal)
    if (!walked.ok) return walked
  }
  return withChest(ctx, chest, async (session) => {
    const stored = await storeInto(ctx, session)
    if (!stored.ok) return stored
    ctx.log.emit({ type: 'items_stored', task: TASK, data: { count: stored.value, chest } })
    await session.withdraw(SAPLING, 1)
    return ok()
  })
}

