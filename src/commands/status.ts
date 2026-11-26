import { z } from 'zod'
import { describeStatus } from '../tasks/index.ts'
import { defineCommand } from './types.ts'

export const status = defineCommand({
  name: 'status',
  usage: 'status',
  description: 'Health, position, held item, cobblestone count and current task',
  args: z.tuple([]),
  async execute (cc) {
    describeStatus(cc.ctx, cc.runner.current, cc.runner.progress).forEach((line) => cc.reply(line))
  }
})
