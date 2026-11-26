// The only file that talks to Mineflayer.

import mineflayer, { type Bot } from 'mineflayer'
import pathfinderPkg from 'mineflayer-pathfinder'
import type { Item } from 'prismarine-item'
import { Vec3 } from 'vec3'
import type { BotAdapter } from './botAdapter.ts'
import type { BlockInfo, InventoryItem, Pos } from './types.ts'

const { pathfinder, Movements, goals } = pathfinderPkg

export interface ConnectOptions {
  host: string
  port: number
  version: string
  username: string
  onDisconnect: (reason: string) => void
}

// Connects and resolves once the bot has spawned in the world.
export function connect (options: ConnectOptions): Promise<BotAdapter> {
  const bot = mineflayer.createBot({
    host: options.host,
    port: options.port,
    version: options.version,
    username: options.username,
    auth: 'offline'
  })
  bot.loadPlugin(pathfinder)

  bot.on('kicked', (reason) => console.log('Kicked from the server:', JSON.stringify(reason)))
  bot.on('error', (err) => console.error('Bot error:', err.message))
  bot.on('end', (reason) => options.onDisconnect(reason))

  return new Promise((resolve, reject) => {
    bot.once('error', reject)
    bot.once('spawn', () => {
      bot.removeListener('error', reject)
      configureSafeMovement(bot)
      resolve(new MineflayerAdapter(bot))
    })
  })
}

// Skyblock rules for walking: never dig, never place blocks, never jump gaps.
// One wrong step on an island means falling into the void.
function configureSafeMovement (bot: Bot): void {
  const movements = new Movements(bot)
  movements.canDig = false
  movements.allow1by1towers = false
  movements.allowParkour = false
  movements.allowSprinting = false
  movements.scafoldingBlocks = []
  movements.maxDropDown = 2
  bot.pathfinder.setMovements(movements)
}

const vec = (p: Pos) => new Vec3(p.x, p.y, p.z)
const pos = (v: { x: number, y: number, z: number }): Pos => ({ x: v.x, y: v.y, z: v.z })

function toItem (item: Item): InventoryItem {
  const max = item.maxDurability ?? null
  return {
    name: item.name,
    count: item.count,
    stackSize: item.stackSize,
    slot: item.slot,
    maxDurability: max,
    durabilityLeft: max === null ? null : max - (item.durabilityUsed ?? 0)
  }
}

class MineflayerAdapter implements BotAdapter {
  private readonly bot: Bot

  constructor (bot: Bot) {
    this.bot = bot
  }

  get username (): string { return this.bot.username }
  get version (): string { return this.bot.version }

  chat (message: string): void {
    this.bot.chat(message)
  }

  onChat (handler: (username: string, message: string) => void): void {
    this.bot.on('chat', (username, message) => {
      if (username !== this.bot.username) handler(username, message)
    })
  }

  position (): Pos { return pos(this.bot.entity.position) }

  eyePosition (): Pos {
    return pos(this.bot.entity.position.offset(0, this.bot.entity.height * 0.9, 0))
  }

  health (): number { return this.bot.health }
  food (): number { return this.bot.food }

  items (): InventoryItem[] { return this.bot.inventory.items().map(toItem) }

  heldItem (): InventoryItem | null {
    return this.bot.heldItem ? toItem(this.bot.heldItem) : null
  }

  emptySlots (): number { return this.bot.inventory.emptySlotCount() }

  async equip (slot: number): Promise<void> {
    const item = this.bot.inventory.slots[slot]
    if (!item) throw new Error(`No item in slot ${slot}`)
    await this.bot.equip(item, 'hand')
  }

  blockAt (p: Pos): BlockInfo | null {
    const block = this.bot.blockAt(vec(p))
    return block ? { name: block.name, pos: pos(block.position) } : null
  }

  findBlocks (names: ReadonlySet<string>, maxDistance: number, count: number): Pos[] {
    return this.bot.findBlocks({ matching: (b) => names.has(b.name), maxDistance, count }).map(pos)
  }

  canDig (p: Pos): boolean {
    const block = this.bot.blockAt(vec(p))
    return block !== null && this.bot.canDigBlock(block)
  }

  async dig (p: Pos): Promise<void> {
    const block = this.bot.blockAt(vec(p))
    if (!block) throw new Error('That block is not loaded')
    await this.bot.dig(block, true)
  }

  stopDigging (): void { this.bot.stopDigging() }

  waitForBlockChange (p: Pos, timeoutMs: number, signal: AbortSignal): Promise<void> {
    return new Promise((resolve) => {
      // Mineflayer emits "blockUpdate:(x, y, z)" for each changed block.
      const event = `blockUpdate:${vec(p)}` as 'blockUpdate'
      const done = () => {
        clearTimeout(timer)
        this.bot.removeListener(event, done)
        signal.removeEventListener('abort', done)
        resolve()
      }
      const timer = setTimeout(done, timeoutMs)
      this.bot.on(event, done)
      signal.addEventListener('abort', done)
    })
  }

  playerPosition (username: string): Pos | null {
    const entity = this.bot.players[username]?.entity
    return entity ? pos(entity.position) : null
  }

  async goto (target: Pos, range: number, signal: AbortSignal): Promise<void> {
    const onAbort = () => this.bot.pathfinder.stop()
    signal.addEventListener('abort', onAbort)
    try {
      await this.bot.pathfinder.goto(new goals.GoalNear(target.x, target.y, target.z, range))
    } finally {
      signal.removeEventListener('abort', onAbort)
    }
  }

  stopMoving (): void { this.bot.pathfinder.stop() }
  clearControls (): void { this.bot.clearControlStates() }
}
