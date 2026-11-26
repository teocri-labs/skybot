import { z } from 'zod'
import { goToOwner } from '../tasks/index.ts'
import { startTask } from './startTask.ts'
import { defineCommand } from './types.ts'

export const come = defineCommand({
  name: 'come',
  usage: 'come',
  description: 'Walk to you (stops whatever I was doing first)',
  args: z.tuple([]),
  async execute (cc) {
    await cc.runner.stop()
    startTask(cc, goToOwner, {})
  }
})
