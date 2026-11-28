import { z } from 'zod'
import { mineCobble } from '../tasks/index.ts'
import { startTask } from './startTask.ts'
import { defineCommand } from './types.ts'

// "mine", or "mine x y z" to name the generator block.
const words = z.array(z.string()).transform((args, ctx) => {
  if (args.length === 0) return {}
  const [x, y, zc] = args.map(Number)
  if (args.length !== 3 || ![x, y, zc].every(Number.isInteger)) {
    ctx.addIssue({ code: 'custom', message: 'expected three whole numbers: x y z' })
    return z.NEVER
  }
  return { spot: { x, y, z: zc } }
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
