// The shape of base.json: where things are on the island.
// Bump LAYOUT_VERSION when the shape changes, and handle old files on load.

import { z } from 'zod'

export const LAYOUT_VERSION = 1

const pos = z.object({ x: z.number().int(), y: z.number().int(), z: z.number().int() })

export const layoutSchema = z.object({
  version: z.literal(LAYOUT_VERSION),
  // The block where cobblestone forms.
  generator: pos.optional(),
  // Where the bot stands while mining.
  standSpot: pos.optional(),
  // The block where the sapling grows, and where the bot stands to tend it.
  treeSpot: pos.optional(),
  treeStand: pos.optional(),
  chests: z.object({
    storage: pos.optional(),
    tools: pos.optional()
  }).optional()
}).strict()

export type BaseLayout = z.infer<typeof layoutSchema>

export const EMPTY_LAYOUT: BaseLayout = { version: LAYOUT_VERSION }
