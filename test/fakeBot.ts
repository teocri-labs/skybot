// A fake BotAdapter with a tiny world, so tasks can be tested without a server.

import type { BotAdapter } from '../src/adapter/botAdapter.ts'
import { posKey, type BlockInfo, type InventoryItem, type Pos } from '../src/adapter/types.ts'
import type { Config } from '../src/config.ts'
import type { BotContext } from '../src/context.ts'
import { EventLogger } from '../src/events/logger.ts'
import type { LoggedEvent } from '../src/events/types.ts'
import { EMPTY_LAYOUT, type BaseLayout } from '../src/layout/schema.ts'

export class FakeBot implements BotAdapter {
  username = 'Skybot'
  version = '26.1'
  said: string[] = []
  blocks = new Map<string, string>()
  inventory: InventoryItem[] = []
  free = 30
  held: number | null = null
  pos: Pos = { x: 0.5, y: 64, z: 0.5 }
  hp = 20
  players = new Map<string, Pos>()
  // Called after each dig, so a test can simulate a generator.
  afterDig: (pos: Pos) => void = () => {}
  private readonly listeners = new Map<string, Set<() => void>>()

  setBlock (p: Pos, name: string): void {
    this.blocks.set(posKey(p), name)
    for (const listener of this.listeners.get(posKey(p)) ?? []) listener()
  }

  chat (message: string): void { this.said.push(message) }
  onChat (): void {}
  position (): Pos { return this.pos }
  eyePosition (): Pos { return { ...this.pos, y: this.pos.y + 1.62 } }
  health (): number { return this.hp }
  food (): number { return 20 }
  items (): InventoryItem[] { return this.inventory }
  heldItem (): InventoryItem | null { return this.inventory.find((i) => i.slot === this.held) ?? null }
  emptySlots (): number { return this.free }
  async equip (slot: number): Promise<void> { this.held = slot }

  blockAt (p: Pos): BlockInfo | null {
    return { name: this.blocks.get(posKey(p)) ?? 'air', pos: p }
  }

  findBlocks (names: ReadonlySet<string>): Pos[] {
    return [...this.blocks.entries()]
      .filter(([, name]) => names.has(name))
      .map(([key]) => { const [x, y, z] = key.split(',').map(Number); return { x, y, z } })
  }

  canDig (): boolean { return true }

  async dig (p: Pos): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve, 5))
    this.setBlock(p, 'air')
    const tool = this.heldItem()
    if (tool?.durabilityLeft != null) tool.durabilityLeft--
    this.afterDig(p)
  }

  stopDigging (): void {}

  waitForBlockChange (p: Pos, timeoutMs: number, signal: AbortSignal): Promise<void> {
    return new Promise((resolve) => {
      const key = posKey(p)
      const set = this.listeners.get(key) ?? new Set()
      this.listeners.set(key, set)
      const done = () => { clearTimeout(timer); set.delete(done); resolve() }
      const timer = setTimeout(done, timeoutMs)
      set.add(done)
      signal.addEventListener('abort', done)
    })
  }

  playerPosition (name: string): Pos | null { return this.players.get(name) ?? null }
  async goto (): Promise<void> {}
  stopMoving (): void {}
  clearControls (): void {}
}

export function pickaxe (durabilityLeft: number, slot = 36): InventoryItem {
  return { name: 'stone_pickaxe', count: 1, stackSize: 1, slot, durabilityLeft, maxDurability: 131 }
}

export function makeContext (bot: FakeBot, layout: BaseLayout = { ...EMPTY_LAYOUT }): { ctx: BotContext, events: LoggedEvent[] } {
  const config: Config = {
    host: 'localhost',
    port: 25565,
    version: '26.1',
    username: 'Skybot',
    owner: 'Owner',
    layoutFile: '/dev/null',
    eventLogFile: '/dev/null'
  }
  const log = new EventLogger(null)
  const events: LoggedEvent[] = []
  log.subscribe((e) => events.push(e))
  return { ctx: { bot, layout, log, config }, events }
}

// A generator: cobblestone at spot with lava next to it, that re-forms
// shortly after each dig.
export function addGenerator (bot: FakeBot, spot: Pos, reformMs = 10): void {
  bot.setBlock(spot, 'cobblestone')
  bot.setBlock({ ...spot, x: spot.x - 1 }, 'lava')
  bot.afterDig = (p) => setTimeout(() => bot.setBlock(p, 'cobblestone'), reformMs)
}
