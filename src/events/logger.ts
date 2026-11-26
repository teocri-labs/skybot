import fs from 'node:fs'
import path from 'node:path'
import type { BotEvent, LoggedEvent } from './types.ts'

type Listener = (event: LoggedEvent) => void

// Writes events as JSON lines and passes them on to listeners.
export class EventLogger {
  private readonly listeners: Listener[] = []
  private readonly file: string | null

  // Pass null for no log file (tests).
  constructor (file: string | null) {
    this.file = file
    if (file) fs.mkdirSync(path.dirname(file), { recursive: true })
  }

  emit (event: BotEvent): void {
    const logged = { t: new Date().toISOString(), ...event } as LoggedEvent
    if (this.file) fs.appendFileSync(this.file, JSON.stringify(logged) + '\n')
    for (const listener of this.listeners) listener(logged)
  }

  subscribe (listener: Listener): () => void {
    this.listeners.push(listener)
    return () => {
      const i = this.listeners.indexOf(listener)
      if (i >= 0) this.listeners.splice(i, 1)
    }
  }
}
