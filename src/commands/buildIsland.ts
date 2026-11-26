import { z } from 'zod'
import { buildIsland as buildIslandTask } from '../tasks/index.ts'
import { startTask } from './startTask.ts'
import { defineCommand } from './types.ts'

// "build-island", "build-island force", "build-island 0 64 0", "build-island 0 64 0 force"
const words = z.array(z.string()).transform((args, ctx) => {
  const force = args.includes('force')
  const coords = args.filter((a) => a !== 'force')
  if (coords.length === 0) return { force }
  const [x, y, zc] = coords.map(Number)
  if (coords.length !== 3 || ![x, y, zc].every(Number.isInteger)) {
    ctx.addIssue({ code: 'custom', message: 'expected three whole numbers: x y z' })
    return z.NEVER
  }
  return { origin: { x, y, z: zc }, force }
})

export const buildIsland = defineCommand({
  name: 'build-island',
  usage: 'build-island [x y z] [force]',
  description: 'Build a test island (needs op). Refuses to build over blocks unless you add force',
  args: words,
  async execute (cc, args) {
    startTask(cc, buildIslandTask, args)
  }
})
