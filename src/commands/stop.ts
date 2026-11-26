import { z } from 'zod'
import { defineCommand } from './types.ts'

export const stop = defineCommand({
  name: 'stop',
  usage: 'stop',
  description: 'Stop whatever I\'m doing',
  args: z.tuple([]),
  async execute (cc) {
    // The runner's halt path says "Stopped" when a task was running.
    const wasRunning = await cc.runner.stop()
    if (!wasRunning) cc.reply('I wasn\'t doing anything.')
  }
})
