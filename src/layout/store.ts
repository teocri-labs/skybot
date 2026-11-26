import fs from 'node:fs'
import { EMPTY_LAYOUT, layoutSchema, type BaseLayout } from './schema.ts'

// Loads base.json. A missing file means an empty layout. An invalid file
// throws, so a broken layout stops the bot at startup, not halfway through a run.
export function loadLayout (file: string): BaseLayout {
  if (!fs.existsSync(file)) return { ...EMPTY_LAYOUT }

  let raw: unknown
  try {
    raw = JSON.parse(fs.readFileSync(file, 'utf8'))
  } catch (err) {
    throw new Error(`${file} is not valid JSON: ${(err as Error).message}`)
  }

  const parsed = layoutSchema.safeParse(raw)
  if (!parsed.success) {
    const problems = parsed.error.issues.map((i) => `  ${i.path.join('.') || '(root)'}: ${i.message}`).join('\n')
    throw new Error(`${file} doesn't match the layout schema:\n${problems}`)
  }
  return parsed.data
}

export function saveLayout (file: string, layout: BaseLayout): void {
  const valid = layoutSchema.parse(layout)
  fs.writeFileSync(file, JSON.stringify(valid, null, 2) + '\n')
}
