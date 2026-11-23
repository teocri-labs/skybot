// Builds a small test Skyblock island with server commands.
// You don't need this if you load a ready-made Skyblock map.
// The bot must be op for this to work.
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

import type { Bot } from 'mineflayer'
import { Vec3 } from 'vec3'

interface Origin { x: number, y: number, z: number }

const DEFAULT_ORIGIN: Origin = { x: 0, y: 64, z: 0 }
const COMMAND_DELAY_MS = 150
// The area build-island clears, relative to the origin.
const AREA_MIN = { x: -6, y: -4, z: -6 }
const AREA_MAX = { x: 6, y: 7, z: 6 }

export function layout (o: Origin, botName: string): string[] {
  const at = (dx: number, dy: number, dz: number) => `${o.x + dx} ${o.y + dy} ${o.z + dz}`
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

function parseArgs (args: string[]): { origin: Origin, force: boolean } | null {
  const force = args.includes('force')
  const coords = args.filter((arg) => arg !== 'force')
  if (coords.length === 0) return { origin: DEFAULT_ORIGIN, force }
  const [x, y, z] = coords.map(Number)
  if (coords.length !== 3 || [x, y, z].some((n) => !Number.isInteger(n))) return null
  return { origin: { x, y, z }, force }
}

// Returns why the area isn't safe to clear, or null if it's empty.
function areaProblem (bot: Bot, o: Origin): string | null {
  for (let dx = AREA_MIN.x; dx <= AREA_MAX.x; dx++) {
    for (let dy = AREA_MIN.y; dy <= AREA_MAX.y; dy++) {
      for (let dz = AREA_MIN.z; dz <= AREA_MAX.z; dz++) {
        const pos = new Vec3(o.x + dx, o.y + dy, o.z + dz)
        const block = bot.blockAt(pos)
        if (!block) return `I can't see the area around ${o.x} ${o.y} ${o.z} from here.`
        if (block.name !== 'air' && !block.name.endsWith('_air')) {
          return `There's already ${block.name} at ${pos.x} ${pos.y} ${pos.z}, and building would erase it.`
        }
      }
    }
  }
  return null
}

export async function buildIsland (bot: Bot, owner: string, args: string[]): Promise<void> {
  const parsed = parseArgs(args)
  if (!parsed) {
    bot.chat('Usage: build-island [x y z] [force], for example "build-island 0 64 0".')
    return
  }
  const { origin, force } = parsed

  if (!force) {
    const problem = areaProblem(bot, origin)
    if (problem) {
      bot.chat(`${problem} Pick an empty spot, or add "force" to build anyway.`)
      return
    }
  }

  bot.chat(`Building the island at ${origin.x} ${origin.y} ${origin.z}...`)
  for (const command of layout(origin, bot.username)) {
    bot.chat(command)
    await sleep(COMMAND_DELAY_MS)
  }
  bot.chat(`/tp ${owner} ${origin.x} ${origin.y} ${origin.z}`)
  bot.chat('Done. The generator is in front of me, and the chests are on the west side.')
}

function sleep (ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}
