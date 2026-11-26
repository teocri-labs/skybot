// Builds a small test Skyblock island with server commands, and writes its
// layout to base.json. You don't need this if you load a ready-made Skyblock
// map. The bot must be op for this to work.
//
// Layout (seen from above, origin O at the island centre, surface at y):
//
//        x: -4 ... 4
//   z=-3   . . . L C H W . .     L lava, C cobblestone forms here,
//   z=-2   . . . . B . . . .     H hole that catches the water, W water,
//   z= 0   S . . . O . . . .     B where the bot stands to mine, O spawn,
//   z= 2   T . . . . . . . .     S storage chest, T tools chest,
//   z= 3   . . . . . . . * .     and * an oak tree in the corner.
//
// Water from W runs into the hole H and stays there. Lava from L runs into C,
// touches that water, and turns into cobblestone. Mine C and it forms again.

import { z } from 'zod'
import type { Pos } from '../adapter/types.ts'
import { checkAreaEmpty } from '../actions/area.ts'
import { runServerCommands } from '../actions/chat.ts'
import { fail } from '../actions/result.ts'
import { LAYOUT_VERSION, type BaseLayout } from '../layout/schema.ts'
import { saveLayout } from '../layout/store.ts'
import { defineTask } from './types.ts'

const COMMAND_DELAY_MS = 150
// The area the build clears, relative to the origin.
const AREA_MIN = { x: -6, y: -4, z: -6 }
const AREA_MAX = { x: 6, y: 7, z: 6 }

const int = z.coerce.number().int()

export const buildIslandArgs = z.object({
  origin: z.object({ x: int, y: int, z: int }).default({ x: 0, y: 64, z: 0 }),
  force: z.boolean().default(false)
})

const offset = (o: Pos, dx: number, dy: number, dz: number): Pos => ({ x: o.x + dx, y: o.y + dy, z: o.z + dz })

export function islandLayout (o: Pos): BaseLayout {
  return {
    version: LAYOUT_VERSION,
    generator: offset(o, 0, -1, -3),
    standSpot: offset(o, 0, 0, -2),
    chests: { storage: offset(o, -4, 0, 0), tools: offset(o, -4, 0, 2) }
  }
}

export function islandCommands (o: Pos, botName: string): string[] {
  const at = (dx: number, dy: number, dz: number) => { const p = offset(o, dx, dy, dz); return `${p.x} ${p.y} ${p.z}` }
  return [
    // Clear the area so the island can be rebuilt any time.
    `/fill ${at(AREA_MIN.x, AREA_MIN.y, AREA_MIN.z)} ${at(AREA_MAX.x, AREA_MAX.y, AREA_MAX.z)} minecraft:air`,

    // 9x9 platform: two layers of dirt with grass on top.
    `/fill ${at(-4, -3, -4)} ${at(4, -2, 4)} minecraft:dirt`,
    `/fill ${at(-4, -1, -4)} ${at(4, -1, 4)} minecraft:grass_block`,

    // Cobblestone generator channel, cut one block into the surface.
    `/fill ${at(-1, -1, -3)} ${at(2, -1, -3)} minecraft:air`,
    `/setblock ${at(1, -2, -3)} minecraft:air`,
    `/setblock ${at(-1, 0, -3)} minecraft:glass`,
    `/setblock ${at(-1, -1, -3)} minecraft:lava`,
    `/setblock ${at(2, -1, -3)} minecraft:water`,

    // Oak tree in the corner, for sticks and saplings later.
    `/fill ${at(2, 2, 2)} ${at(4, 3, 4)} minecraft:oak_leaves[persistent=true]`,
    `/fill ${at(3, 4, 3)} ${at(3, 4, 3)} minecraft:oak_leaves[persistent=true]`,
    `/fill ${at(3, 0, 3)} ${at(3, 3, 3)} minecraft:oak_log`,

    // Two chests, kept apart so they don't merge into one double chest.
    `/setblock ${at(-4, 0, 0)} minecraft:chest[facing=east]`,
    `/setblock ${at(-4, 0, 2)} minecraft:chest[facing=east]`,
    `/item replace block ${at(-4, 0, 2)} container.0 with minecraft:stone_pickaxe`,
    `/item replace block ${at(-4, 0, 2)} container.1 with minecraft:stone_pickaxe`,

    // Spawn on the island, and give the bot a pickaxe to work with.
    `/setworldspawn ${at(0, 0, 0)}`,
    `/give ${botName} minecraft:stone_pickaxe`,
    `/tp ${botName} ${at(0, 0, -2)}`
  ]
}

export const buildIsland = defineTask({
  name: 'buildIsland',
  description: 'Build a small test island with a cobblestone generator and chests, and save its layout to base.json. Needs op.',
  args: buildIslandArgs,

  async run (ctx, { origin, force }, signal) {
    if (!force) {
      const empty = checkAreaEmpty(ctx, offset(origin, AREA_MIN.x, AREA_MIN.y, AREA_MIN.z), offset(origin, AREA_MAX.x, AREA_MAX.y, AREA_MAX.z))
      if (!empty.ok) return empty
    }

    ctx.bot.chat(`Building the island at ${origin.x} ${origin.y} ${origin.z}...`)
    const commands = [...islandCommands(origin, ctx.bot.username), `/tp ${ctx.config.owner} ${origin.x} ${origin.y} ${origin.z}`]
    const finished = await runServerCommands(ctx, commands, COMMAND_DELAY_MS, signal)
    if (!finished) return fail('cancelled')

    // The island builder is the only thing that writes base.json.
    const layout = islandLayout(origin)
    saveLayout(ctx.config.layoutFile, layout)
    Object.assign(ctx.layout, layout)
    ctx.log.emit({ type: 'layout_saved', task: 'buildIsland', data: { path: ctx.config.layoutFile } })

    return { ok: true, message: 'Done. The generator is in front of me, and the chests are on the west side.' }
  }
})
