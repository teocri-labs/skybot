import { z } from 'zod'
import { mineCobble } from '../tasks/index.ts'
import { parseCoords } from './args.ts'
import { startTask } from './startTask.ts'
import { defineCommand } from './types.ts'

// "mine", or "mine x y z" to name the generator block.
const words = z.array(z.string()).transform((args, ctx) => {
  if (args.length === 0) return {}
  const spot = parseCoords(args, ctx)
  return spot === z.NEVER ? z.NEVER : { spot }
})

export const mine = defineCommand({
  name: 'mine',
  usage: 'mine [x y z]',
  description: 'Mine the cobblestone generator next to me until you say stop. Add x y z to pick the block (I remember it)',
  args: words,
  async execute (cc, args) {
    startTask(cc, mineCobble, args)
  }
})
