// Builds a small test Skyblock island with server commands.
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

const DEFAULT_ORIGIN = { x: 0, y: 64, z: 0 }
const COMMAND_DELAY_MS = 150

function layout (o, botName) {
  const at = (dx, dy, dz) => `${o.x + dx} ${o.y + dy} ${o.z + dz}`
  return [
    // Clear the area so the island can be rebuilt any time.
    `/fill ${at(-6, -4, -6)} ${at(6, 7, 6)} minecraft:air`,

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

function parseOrigin (args) {
  if (args.length === 0) return DEFAULT_ORIGIN
  const [x, y, z] = args.map(Number)
  if (args.length !== 3 || [x, y, z].some((n) => !Number.isInteger(n))) return null
  return { x, y, z }
}

async function buildIsland (bot, owner, args) {
  const origin = parseOrigin(args)
  if (!origin) {
    bot.chat('Usage: build-island [x y z], for example "build-island 0 64 0".')
    return
  }

  bot.chat(`Building the island at ${origin.x} ${origin.y} ${origin.z}...`)
  for (const command of layout(origin, bot.username)) {
    bot.chat(command)
    await sleep(COMMAND_DELAY_MS)
  }
  bot.chat(`/tp ${owner} ${origin.x} ${origin.y} ${origin.z}`)
  bot.chat('Done. The generator is in front of me, and the chests are on the west side.')
}

function sleep (ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

module.exports = { buildIsland, layout }
