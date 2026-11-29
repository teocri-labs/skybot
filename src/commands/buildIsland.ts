import { z } from 'zod'
import { buildIsland as buildIslandTask } from '../tasks/index.ts'
import { parseCoords } from './args.ts'
import { startTask } from './startTask.ts'
import { defineCommand } from './types.ts'

// "build-island", "build-island force", "build-island 0 64 0", "build-island 0 64 0 force"
const words = z.array(z.string()).transform((args, ctx) => {
  const force = args.includes('force')
  const coords = args.filter((a) => a !== 'force')
  if (coords.length === 0) return { force }
  const origin = parseCoords(coords, ctx)
  return origin === z.NEVER ? z.NEVER : { origin, force }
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
