import { z } from 'zod'

// Three whole numbers, x y z, like the Targeted Block numbers in F3.
export function parseCoords (words: string[], ctx: z.RefinementCtx): { x: number, y: number, z: number } | typeof z.NEVER {
  const [x, y, zc] = words.map(Number)
  if (words.length !== 3 || ![x, y, zc].every(Number.isInteger)) {
    ctx.addIssue({ code: 'custom', message: 'expected three whole numbers: x y z' })
    return z.NEVER
  }
  return { x, y, z: zc }
}

export const coords = z.array(z.string()).transform((words, ctx) => parseCoords(words, ctx))
