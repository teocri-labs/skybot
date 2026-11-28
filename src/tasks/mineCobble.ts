// Mines a cobblestone generator over and over, using a chest in reach to
// store what it mines. It stores when its inventory is full and when you say
// "store". Getting a pickaxe (swap, craft, storing on the way) is up to
// ensurePickaxe. With no pickaxe to be had, it waits a while for one.
//
// The generator and chests come from base.json if they're set there and in
// reach. Otherwise the bot looks next to itself: a cobblestone block with lava
// beside it, and the nearest chest or barrel. One chest can do both jobs.
// "mine x y z" names the generator block instead, and saves it to base.json.
// Without a chest it still mines, and stops when it's full or out of pickaxes.

import { z } from 'zod'
import type { Pos } from '../adapter/types.ts'
import { storeItems } from '../actions/chest.ts'
import { findCraftingTableInReach } from '../actions/craft.ts'
import { hasRoomFor } from '../actions/inventory.ts'
import { blockNameAt, findGenerator, inReach, mineBlock, waitForBlockChange } from '../actions/mining.ts'
import { ensurePickaxe, type SupplyPlaces } from '../actions/pickaxeSupply.ts'
import { fail, ok, type Failure, type Result } from '../actions/result.ts'
import { pause } from '../actions/wait.ts'
import type { BotContext } from '../context.ts'
import { saveLayout } from '../layout/store.ts'
import { locateChest } from './chests.ts'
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

type State = 'prepare' | 'store' | 'waitForPickaxe' | 'waitForBlock' | 'mine'

export const mineCobble = defineTask({
  name: 'mineCobble',
  description: 'Mine a cobblestone generator next to the bot until stopped, storing the cobble and swapping or crafting pickaxes with a chest and crafting table in reach.',
  args: z.object({
    // How long to wait for a spare pickaxe in the chest, and how often to look.
    pickaxeWaitMs: z.number().int().positive().default(2 * 60_000),
    pickaxeCheckMs: z.number().int().positive().default(5_000),
    // The generator block, when the owner names it with "mine x y z".
    spot: z.object({ x: z.number().int(), y: z.number().int(), z: z.number().int() }).optional()
  }),
  accepts: ['store'],

  async run (ctx, args, signal, inbox): Promise<TaskOutcome> {
    const found = locate(ctx, args.spot)
    if (!found.ok) return found
    const { spot, places } = found.value
    announce(ctx, spot, places, args.spot !== undefined)

    let state: State = 'prepare'
    let mined = 0
    let stored = 0
    let lastMinedAt = Date.now()
    let waitingSince: number | null = null
    const halt = (failure: Failure): TaskOutcome =>
      ({ ...failure, summary: `after ${mined} blocks` + (stored ? `, ${stored} items stored` : '') })

    // Gets a usable pickaxe. 'none' means wait and try again.
    const supplyPickaxe = async (): Promise<'ready' | 'none' | Failure> => {
      const supplied = await ensurePickaxe(ctx, places, MIN_PICKAXE_DURABILITY, 'mineCobble')
      stored += supplied.stored
      const { pickaxe } = supplied
      if (!pickaxe.ok) return pickaxe.reason === 'no_spare_pickaxe' ? 'none' : pickaxe
      if (pickaxe.value === 'swapped') ctx.bot.chat('Swapped in a fresh pickaxe from the chest.')
      if (pickaxe.value === 'crafted') ctx.bot.chat('Crafted a stone pickaxe at the crafting table.')
      if (pickaxe.value !== 'held') lastMinedAt = Date.now()
      return 'ready'
    }

    while (true) {
      if (signal.aborted) return halt(fail('cancelled'))

      switch (state) {
        case 'prepare': {
          const failure = runGuards(ctx, [healthAbove(MIN_HEALTH), withinReachOf(spot)])
          if (failure) return halt(failure)

          if (inbox.take('store')) {
            if (places.storageChest) {
              state = 'store'
              break
            }
            ctx.bot.chat('There\'s no chest in my reach to store into.')
          }

          if (!hasRoomFor(ctx, 'cobblestone')) {
            if (!places.storageChest) return halt(fail('inventory_full'))
            state = 'store'
            break
          }

          const pickaxe = await supplyPickaxe()
          if (pickaxe === 'none') state = 'waitForPickaxe'
          else if (pickaxe === 'ready') state = 'waitForBlock'
          else return halt(pickaxe)
          break
        }

        case 'store': {
          const chest = places.storageChest!
          const result = await storeItems(ctx, chest)
          if (!result.ok) return halt(result)
          stored += result.value
          ctx.log.emit({ type: 'items_stored', task: 'mineCobble', data: { count: result.value, chest } })
          lastMinedAt = Date.now()
          state = 'prepare'
          break
        }

        case 'waitForPickaxe': {
          if (waitingSince === null) {
            waitingSince = Date.now()
            const what = places.craftingTable ? 'a pickaxe, or sticks and cobblestone to craft one,' : 'a pickaxe'
            ctx.bot.chat(`My pickaxe is worn and there's no spare. Waiting for ${what} in the chest (up to ${minutes(args.pickaxeWaitMs)}).`)
          }
          if (Date.now() - waitingSince >= args.pickaxeWaitMs) {
            return halt(fail('no_spare_pickaxe', `waited ${minutes(args.pickaxeWaitMs)}`))
          }
          await pause(args.pickaxeCheckMs, signal)
          if (signal.aborted) break

          const pickaxe = await supplyPickaxe()
          if (pickaxe === 'none') break
          if (pickaxe !== 'ready') return halt(pickaxe)
          waitingSince = null
          state = 'waitForBlock'
          break
        }

        case 'waitForBlock': {
          const name = blockNameAt(ctx, spot)
          if (name && OUTPUTS.has(name)) {
            state = 'mine'
            break
          }
          if (Date.now() - lastMinedAt > GENERATOR_TIMEOUT_MS) return halt(fail('generator_idle'))
          await waitForBlockChange(ctx, spot, RECHECK_MS, signal)
          break
        }

        case 'mine': {
          const result = await mineBlock(ctx, spot, signal)
          if (!result.ok) return halt(result)
          mined++
          lastMinedAt = Date.now()
          ctx.log.emit({ type: 'block_mined', task: 'mineCobble', data: { block: result.value, total: mined } })
          state = 'prepare'
          break
        }
      }
    }
  }
})

// Finds the generator block, the chests and the crafting table.
function locate (ctx: BotContext, named: Pos | undefined): Result<{ spot: Pos, places: SupplyPlaces }> {
  let spot: Pos
  const fromLayout = ctx.layout.generator
  if (named) {
    if (!inReach(ctx, named)) return fail('out_of_reach', `the block at ${named.x} ${named.y} ${named.z}`)
    spot = named
    // Remember it, so a plain "mine" uses it next time.
    ctx.layout.generator = named
    saveLayout(ctx.config.layoutFile, ctx.layout)
    ctx.log.emit({ type: 'generator_found', task: 'mineCobble', data: { pos: named, source: 'command' } })
  } else if (fromLayout && inReach(ctx, fromLayout)) {
    spot = fromLayout
    ctx.log.emit({ type: 'generator_found', task: 'mineCobble', data: { pos: fromLayout, source: 'layout' } })
  } else {
    const found = findGenerator(ctx, OUTPUTS, SEARCH_RADIUS)
    if (!found.ok) return found
    spot = found.value
    ctx.log.emit({ type: 'generator_found', task: 'mineCobble', data: { pos: spot, source: 'search' } })
  }
  const storageChest = locateChest(ctx, 'storage', 'mineCobble')
  const places: SupplyPlaces = {
    storageChest,
    toolChest: locateChest(ctx, 'tools', 'mineCobble') ?? storageChest,
    craftingTable: findCraftingTableInReach(ctx)
  }
  return ok({ spot, places })
}

function announce (ctx: BotContext, spot: Pos, places: SupplyPlaces, named: boolean): void {
  ctx.bot.chat(`Mining the block at ${spot.x} ${spot.y} ${spot.z}. ` +
    (places.storageChest
      ? 'I\'ll use the chest next to me for cobble and pickaxes'
      : 'There\'s no chest in reach, so I\'ll stop when I\'m full') +
    (places.craftingTable ? ', and the crafting table to make new pickaxes.' : '.') +
    (named ? '' : ' Wrong block? Look at the right one and type "mine x y z" with the Targeted Block numbers from F3.'))
}

function minutes (ms: number): string {
  const m = Math.round(ms / 60_000)
  return m === 1 ? '1 minute' : m >= 1 ? `${m} minutes` : `${Math.round(ms / 1000)} seconds`
}
