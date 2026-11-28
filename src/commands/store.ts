import { z } from 'zod'
import { storeInChest } from '../tasks/index.ts'
import { startTask } from './startTask.ts'
import { defineCommand } from './types.ts'

export const store = defineCommand({
  name: 'store',
  usage: 'store',
  description: 'Store everything except tools in the chest next to me, even while mining',
  args: z.tuple([]),
  async execute (cc) {
    const asked = cc.runner.request('store')
    if (asked === 'accepted') cc.reply('I\'ll store at the next block and keep going.')
    else if (asked === 'idle') startTask(cc, storeInChest, {})
    else cc.reply(`I can't store while doing ${cc.runner.current}. Say "stop" first.`)
  }
})
