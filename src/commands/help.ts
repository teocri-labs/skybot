import { z } from 'zod'
import { defineCommand } from './types.ts'

export const help = defineCommand({
  name: 'help',
  usage: 'help',
  description: 'List the commands',
  args: z.tuple([]),
  async execute (cc) {
    cc.reply(`Commands: ${cc.commandNames.join(', ')}.`)
    cc.reply('mine: stand me next to a cobblestone generator and I\'ll mine it until you say stop.')
  }
})
