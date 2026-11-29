import { z } from 'zod'
import { tendTree } from '../tasks/index.ts'
import { startTask } from './startTask.ts'
import { defineCommand } from './types.ts'

export const trees = defineCommand({
  name: 'trees',
  usage: 'trees',
  description: 'Tend the tree: wait for it to grow, chop it, store the logs and saplings, replant',
  args: z.tuple([]),
  async execute (cc) {
    startTask(cc, tendTree, {})
  }
})
