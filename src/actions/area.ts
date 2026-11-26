import type { Pos } from '../adapter/types.ts'
import type { BotContext } from '../context.ts'
import { fail, ok, type Result } from './result.ts'

// Checks that every block in the box is air and loaded.
export function checkAreaEmpty (ctx: BotContext, min: Pos, max: Pos): Result {
  for (let x = min.x; x <= max.x; x++) {
    for (let y = min.y; y <= max.y; y++) {
      for (let z = min.z; z <= max.z; z++) {
        const block = ctx.bot.blockAt({ x, y, z })
        if (!block) return fail('area_not_loaded', `around ${x} ${y} ${z}`)
        if (block.name !== 'air' && !block.name.endsWith('_air')) {
          return fail('area_not_empty', `${block.name} at ${x} ${y} ${z}`)
        }
      }
    }
  }
  return ok()
}
