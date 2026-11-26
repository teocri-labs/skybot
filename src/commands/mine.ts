import { z } from 'zod'
import { mineCobble } from '../tasks/index.ts'
import { startTask } from './startTask.ts'
import { defineCommand } from './types.ts'

export const mine = defineCommand({
  name: 'mine',
  usage: 'mine',
  description: 'Mine the cobblestone generator next to me until you say stop',
  args: z.tuple([]),
  async execute (cc) {
    startTask(cc, mineCobble, {})
  }
})
