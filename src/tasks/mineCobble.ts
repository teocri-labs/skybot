// Mines a cobblestone generator over and over, using a chest in reach to
// store what it mines and to swap worn pickaxes for fresh ones. It stores
// every time it opens the chest, and when you say "store". With no spare
// pickaxe it waits a while for you to put one in the chest.
//
// The generator and chests come from base.json if they're set there and in
// reach. Otherwise the bot looks next to itself: a cobblestone block with lava
// beside it, and the nearest chest or barrel. One chest can do both jobs.
// Without a chest it still mines, and stops when it's full or out of pickaxes.
//
// "mine x y z" names the generator block instead, and saves it to base.json.
// With a crafting table in reach, the bot crafts a stone pickaxe when there's
// no spare, from cobblestone and sticks in its inventory or the chest.

import { z } from 'zod'
import type { Pos } from '../adapter/types.ts'
import { storeItems, swapPickaxe } from '../actions/chest.ts'
import { equipBestPickaxe, hasRoomFor } from '../actions/inventory.ts'
import { craftStonePickaxe, findCraftingTableInReach } from '../actions/craft.ts'
import { blockNameAt, findGenerator, inReach, mineBlock, waitForBlockChange } from '../actions/mining.ts'
import { fail } from '../actions/result.ts'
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

type State = 'locate' | 'prepare' | 'store' | 'swapPickaxe' | 'waitForPickaxe' | 'waitForBlock' | 'mine'

// Plain data, so progress could be saved and resumed later.
export interface MineCobbleProgress {
  state: State
  spot: Pos | null
  storageChest: Pos | null
  toolChest: Pos | null
  craftingTable: Pos | null
  mined: number
  stored: number
  lastMinedAt: number
  waitingSince: number | null
}

export const mineCobble = defineTask({
  name: 'mineCobble',
  description: 'Mine a cobblestone generator next to the bot until stopped, storing the cobble and swapping pickaxes with a chest in reach.',
  args: z.object({
    // How long to wait for a spare pickaxe in the chest, and how often to look.
    pickaxeWaitMs: z.number().int().positive().default(2 * 60_000),
    pickaxeCheckMs: z.number().int().positive().default(5_000),
    // The generator block, when the owner names it with "mine x y z".
    spot: z.object({ x: z.number().int(), y: z.number().int(), z: z.number().int() }).optional()
  }),
  accepts: ['store'],

  async run (ctx, args, signal, inbox): Promise<TaskOutcome> {
    const progress: MineCobbleProgress = {
      state: 'locate', spot: null, storageChest: null, toolChest: null, craftingTable: null, mined: 0, stored: 0, lastMinedAt: Date.now(), waitingSince: null
    }
    const summary = () => `after ${progress.mined} blocks` + (progress.stored ? `, ${progress.stored} items stored` : '')

    while (true) {
      if (signal.aborted) return { ...fail('cancelled'), summary: summary() }

      switch (progress.state) {
        case 'locate': {
          const fromLayout = ctx.layout.generator
          if (args.spot) {
            const { x, y, z } = args.spot
            if (!inReach(ctx, args.spot)) return fail('out_of_reach', `the block at ${x} ${y} ${z}`)
            progress.spot = args.spot
            // Remember it, so a plain "mine" uses it next time.
            ctx.layout.generator = args.spot
            saveLayout(ctx.config.layoutFile, ctx.layout)
            ctx.log.emit({ type: 'generator_found', task: 'mineCobble', data: { pos: args.spot, source: 'command' } })
          } else if (fromLayout && inReach(ctx, fromLayout)) {
            progress.spot = fromLayout
            ctx.log.emit({ type: 'generator_found', task: 'mineCobble', data: { pos: fromLayout, source: 'layout' } })
          } else {
            const found = findGenerator(ctx, OUTPUTS, SEARCH_RADIUS)
            if (!found.ok) return found
            progress.spot = found.value
            ctx.log.emit({ type: 'generator_found', task: 'mineCobble', data: { pos: found.value, source: 'search' } })
          }
          progress.storageChest = locateChest(ctx, 'storage', 'mineCobble')
          progress.toolChest = locateChest(ctx, 'tools', 'mineCobble') ?? progress.storageChest
          progress.craftingTable = findCraftingTableInReach(ctx)

          const { x, y, z } = progress.spot
          ctx.bot.chat(`Mining the block at ${x} ${y} ${z}. ` +
            (progress.storageChest
              ? 'I\'ll use the chest next to me for cobble and pickaxes'
              : 'There\'s no chest in reach, so I\'ll stop when I\'m full') +
            (progress.craftingTable ? ', and the crafting table to make new pickaxes.' : '.') +
            (args.spot ? '' : ' Wrong block? Look at the right one and type "mine x y z" with the Targeted Block numbers from F3.'))
          progress.state = 'prepare'
          break
        }

        case 'prepare': {
          const failure = runGuards(ctx, [healthAbove(MIN_HEALTH), withinReachOf(progress.spot!)])
          if (failure) return { ...failure, summary: summary() }

          if (inbox.take('store')) {
            if (progress.storageChest) {
              progress.state = 'store'
              break
            }
            ctx.bot.chat('There\'s no chest in my reach to store into.')
          }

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
          const failure = await store(ctx, progress)
          if (failure) return { ...failure, summary: summary() }
          progress.lastMinedAt = Date.now()
          progress.state = 'prepare'
          break
        }

        case 'swapPickaxe': {
          // Store first, so the cobble for crafting a new pickaxe is in the chest.
          if (progress.storageChest) {
            const failure = await store(ctx, progress)
            if (failure) return { ...failure, summary: summary() }
          }
          const swapped = await getPickaxe(ctx, progress)
          if (swapped === 'no_spare') {
            progress.state = 'waitForPickaxe'
            break
          }
          if (swapped !== 'ok') return { ...swapped, summary: summary() }
          progress.state = 'waitForBlock'
          break
        }

        case 'waitForPickaxe': {
          if (progress.waitingSince === null) {
            progress.waitingSince = Date.now()
            ctx.bot.chat(progress.craftingTable
              ? `My pickaxe is worn and there's no spare. Waiting for a pickaxe, or sticks and cobblestone to craft one, in the chest (up to ${minutes(args.pickaxeWaitMs)}).`
              : `My pickaxe is worn and there's no spare. Waiting for a pickaxe in the chest (up to ${minutes(args.pickaxeWaitMs)}).`)
          }
          if (Date.now() - progress.waitingSince >= args.pickaxeWaitMs) {
            return { ...fail('no_spare_pickaxe', `waited ${minutes(args.pickaxeWaitMs)}`), summary: summary() }
          }
          await pause(args.pickaxeCheckMs, signal)
          if (signal.aborted) break

          const swapped = await getPickaxe(ctx, progress)
          if (swapped === 'no_spare') break
          if (swapped !== 'ok') return { ...swapped, summary: summary() }
          progress.waitingSince = null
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

// Stores everything except tools. Returns a failure to halt on, or null.
async function store (ctx: BotContext, progress: MineCobbleProgress) {
  const chest = progress.storageChest!
  const stored = await storeItems(ctx, chest)
  if (!stored.ok) return stored
  progress.stored += stored.value
  ctx.log.emit({ type: 'items_stored', task: 'mineCobble', data: { count: stored.value, chest } })
  return null
}

// Swaps in a spare pickaxe, or else crafts one if there's a crafting table.
// 'no_spare' means neither worked yet, so try again later.
async function getPickaxe (ctx: BotContext, progress: MineCobbleProgress) {
  const swapped = await trySwap(ctx, progress)
  if (swapped !== 'no_spare' || !progress.craftingTable) return swapped
  return tryCraft(ctx, progress)
}

async function tryCraft (ctx: BotContext, progress: MineCobbleProgress) {
  const table = progress.craftingTable!
  const crafted = await craftStonePickaxe(ctx, table, progress.storageChest)
  if (!crafted.ok) return crafted.reason === 'no_ingredients' ? 'no_spare' as const : crafted
  ctx.log.emit({ type: 'pickaxe_crafted', task: 'mineCobble', data: { item: 'stone_pickaxe', table } })

  const pickaxe = await equipBestPickaxe(ctx, MIN_PICKAXE_DURABILITY)
  if (!pickaxe.ok) return pickaxe
  ctx.bot.chat('Crafted a stone pickaxe at the crafting table.')
  progress.lastMinedAt = Date.now()
  return 'ok' as const
}

// Swaps in a spare pickaxe and equips it. 'no_spare' means try again later.
async function trySwap (ctx: BotContext, progress: MineCobbleProgress) {
  const chest = progress.toolChest!
  const swapped = await swapPickaxe(ctx, chest, MIN_PICKAXE_DURABILITY)
  if (!swapped.ok) return swapped.reason === 'no_spare_pickaxe' ? 'no_spare' as const : swapped
  ctx.log.emit({ type: 'pickaxe_swapped', task: 'mineCobble', data: { durabilityLeft: Number.isFinite(swapped.value) ? swapped.value : null, chest } })

  // Equip right away: if the new pickaxe still isn't usable, stop instead of
  // swapping back and forth.
  const pickaxe = await equipBestPickaxe(ctx, MIN_PICKAXE_DURABILITY)
  if (!pickaxe.ok) return pickaxe
  ctx.bot.chat('Swapped in a fresh pickaxe from the chest.')
  progress.lastMinedAt = Date.now()
  return 'ok' as const
}

function minutes (ms: number): string {
  const m = Math.round(ms / 60_000)
  return m === 1 ? '1 minute' : m >= 1 ? `${m} minutes` : `${Math.round(ms / 1000)} seconds`
}
