import { z } from 'zod'
import { defineCommand } from './types.ts'

export const crafted = defineCommand({
  name: 'crafted',
  usage: 'crafted',
  description: 'What I crafted and used up since I started',
  args: z.tuple([]),
  async execute (cc) {
    cc.reply(cc.crafts.describe())
  }
})
