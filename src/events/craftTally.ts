// Adds up what the bot crafted and used since it started, for the "crafted"
// command. The full record is the crafted events in the event log.

import type { EventLogger } from './logger.ts'

type Counts = Map<string, number>

export class CraftTally {
  private readonly made: Counts = new Map()
  private readonly used: Counts = new Map()

  constructor (log: EventLogger) {
    log.subscribe((event) => {
      if (event.type !== 'crafted') return
      add(this.made, event.data.made)
      add(this.used, event.data.used)
    })
  }

  describe (): string {
    if (this.made.size === 0) return 'I haven\'t crafted anything since I started.'
    return `Since I started, I crafted ${list(this.made)}, and used ${list(this.used)}.`
  }
}

// One line per craft, for the console: "Crafted 4 stick (used 2 oak_planks)".
export function describeCraft (data: { made: Record<string, number>, used: Record<string, number> }): string {
  return `Crafted ${list(new Map(Object.entries(data.made)))} (used ${list(new Map(Object.entries(data.used)))})`
}

function add (into: Counts, items: Record<string, number>): void {
  for (const [name, count] of Object.entries(items)) into.set(name, (into.get(name) ?? 0) + count)
}

function list (counts: Counts): string {
  return counts.size === 0 ? 'nothing' : [...counts].map(([name, count]) => `${count} ${name}`).join(', ')
}
