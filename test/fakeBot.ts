// A fake BotAdapter with a tiny world, so tasks can be tested without a server.

import type { BotAdapter, ChestSession } from '../src/adapter/botAdapter.ts'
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
  // Chests by position. Each has a number of slots and its items.
  chests = new Map<string, { size: number, items: InventoryItem[] }>()
  private readonly listeners = new Map<string, Set<() => void>>()

  addChest (p: Pos, items: InventoryItem[] = [], size = 27): void {
    this.setBlock(p, 'chest')
    this.chests.set(posKey(p), { size, items })
  }

  // How many times a chest was opened.
  chestOpens = 0

  async openChest (p: Pos): Promise<ChestSession> {
    this.chestOpens++
    const chest = this.chests.get(posKey(p))
    if (!chest) throw new Error('not a chest')
    const bot = this
    const freeChestSlot = () => {
      for (let s = 0; s < chest.size; s++) if (!chest.items.some((i) => i.slot === s)) return s
      return null
    }
    const freeInvSlot = () => {
      for (let s = 9; s < 45; s++) if (!bot.inventory.some((i) => i.slot === s)) return s
      return null
    }
    return {
      items: () => chest.items,
      emptySlots: () => chest.size - chest.items.length,
      async depositAll (name) {
        let moved = 0
        for (const item of bot.inventory.filter((i) => i.name === name)) {
          const slot = freeChestSlot()
          if (slot === null) break
          bot.inventory = bot.inventory.filter((i) => i !== item)
          chest.items.push({ ...item, slot })
          bot.free++
          moved += item.count
        }
        return moved
      },
      async depositSlot (invSlot) {
        const item = bot.inventory.find((i) => i.slot === invSlot)
        const slot = freeChestSlot()
        if (!item || slot === null) return false
        bot.inventory = bot.inventory.filter((i) => i !== item)
        chest.items.push({ ...item, slot })
        bot.free++
        return true
      },
      async withdrawSlot (chestSlot) {
        const item = chest.items.find((i) => i.slot === chestSlot)
        const slot = freeInvSlot()
        if (!item || slot === null || bot.free === 0) return false
        chest.items = chest.items.filter((i) => i !== item)
        bot.inventory.push({ ...item, slot })
        bot.free--
        return true
      },
      async withdraw (name, count) {
        let moved = 0
        for (const item of chest.items.filter((i) => i.name === name)) {
          if (moved >= count) break
          const take = Math.min(item.count, count - moved)
          const slot = freeInvSlot()
          if (slot === null || bot.free === 0) break
          item.count -= take
          if (item.count === 0) chest.items = chest.items.filter((i) => i !== item)
          bot.inventory.push({ ...item, count: take, slot })
          bot.free--
          moved += take
        }
        return moved
      },
      close () {}
    }
  }

  // A few real recipes: planks from a log, sticks from planks, a stone pickaxe.
  async craft (name: string, tablePos: Pos): Promise<void> {
    if (this.blocks.get(posKey(tablePos)) !== 'crafting_table') throw new Error('not a crafting table')
    let needs: [(n: string) => boolean, number][]
    let makes = 1
    if (name.endsWith('_planks')) { needs = [[(n) => n === name.replace(/_planks$/, '_log'), 1]]; makes = 4 }
    else if (name === 'stick') { needs = [[(n) => n.endsWith('_planks'), 2]]; makes = 4 }
    else if (name === 'stone_pickaxe') needs = [[(n) => n === 'cobblestone', 3], [(n) => n === 'stick', 2]]
    else throw new Error(`no recipe for ${name}`)

    for (const [matches, count] of needs) {
      if (this.inventory.filter((i) => matches(i.name)).reduce((n, i) => n + i.count, 0) < count) throw new Error('missing ingredients')
    }
    for (const [matches, count] of needs) {
      let left = count
      for (const item of this.inventory.filter((i) => matches(i.name))) {
        const take = Math.min(item.count, left)
        item.count -= take
        left -= take
      }
    }
    const emptied = this.inventory.filter((i) => i.count === 0).length
    this.inventory = this.inventory.filter((i) => i.count > 0)
    this.free += emptied

    const existing = this.inventory.find((i) => i.name === name && i.count + makes <= i.stackSize)
    if (existing) { existing.count += makes; return }
    let slot = 9
    while (this.inventory.some((i) => i.slot === slot)) slot++
    this.inventory.push(name === 'stone_pickaxe' ? pickaxe(131, slot) : item(name, makes, slot))
    this.free--
  }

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

  findBlocks (names: ReadonlySet<string>, _maxDistance?: number, _count?: number): Pos[] {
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
  // Items lying on the ground. Walking onto one picks it up.
  drops: { pos: Pos, item: InventoryItem }[] = []
  // Places goto can't reach, by posKey.
  unreachable = new Set<string>()

  async goto (target: Pos): Promise<void> {
    if (this.unreachable.has(posKey(target))) throw new Error('No path to the goal!')
    this.pos = { x: target.x + 0.5, y: target.y, z: target.z + 0.5 }
    for (const drop of this.drops.filter((d) => posKey(d.pos) === posKey(target))) {
      this.drops = this.drops.filter((d) => d !== drop)
      let slot = 9
      while (this.inventory.some((i) => i.slot === slot)) slot++
      this.inventory.push({ ...drop.item, slot })
      this.free--
    }
  }

  droppedItems (center: Pos, radius: number): Pos[] {
    return this.drops.map((d) => d.pos)
      .filter((p) => Math.hypot(p.x - center.x, p.y - center.y, p.z - center.z) <= radius)
  }

  async place (itemName: string, p: Pos): Promise<void> {
    const item = this.inventory.find((i) => i.name === itemName)
    if (!item) throw new Error(`no ${itemName}`)
    item.count--
    if (item.count === 0) { this.inventory = this.inventory.filter((i) => i !== item); this.free++ }
    this.setBlock(p, itemName)
  }
  stopMoving (): void {}
  clearControls (): void {}
}

export function pickaxe (durabilityLeft: number, slot = 36): InventoryItem {
  return { name: 'stone_pickaxe', count: 1, stackSize: 1, slot, durabilityLeft, maxDurability: 131 }
}

export function cobble (count: number, slot: number): InventoryItem {
  return { name: 'cobblestone', count, stackSize: 64, slot, durabilityLeft: null, maxDurability: null }
}

export function item (name: string, count: number, slot: number): InventoryItem {
  return { name, count, stackSize: 64, slot, durabilityLeft: null, maxDurability: null }
}

export function sticks (count: number, slot: number): InventoryItem {
  return item('stick', count, slot)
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
