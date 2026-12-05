// The only file that talks to Mineflayer.

import mineflayer, { type Bot, type Chest } from 'mineflayer'
import pathfinderPkg from 'mineflayer-pathfinder'
import type { Item } from 'prismarine-item'
import { Vec3 } from 'vec3'
import type { BotAdapter, ChatChannel, ChestSession } from './botAdapter.ts'
import { explainKick } from './disconnectReasons.ts'
import type { BlockInfo, InventoryItem, Pos } from './types.ts'

const { pathfinder, Movements, goals } = pathfinderPkg

export interface ConnectOptions {
  host: string
  port: number
  // false asks the server which version it runs.
  version: string | false
  // offline: any name, for offline-mode servers. microsoft: a real account.
  auth: 'offline' | 'microsoft'
  // Offline: the bot's name. Microsoft: which cached account to use.
  username: string
  // Where Microsoft sign-in tokens are cached.
  authCacheDir: string
  onDisconnect: (reason: string) => void
}

// Connects and resolves once the bot has spawned in the world.
export function connect (options: ConnectOptions): Promise<BotAdapter> {
  const bot = mineflayer.createBot({
    host: options.host,
    port: options.port,
    // Mineflayer asks the server for its version when this is undefined.
    version: options.version || undefined,
    username: options.username,
    auth: options.auth,
    profilesFolder: options.authCacheDir,
    onMsaCode: (data) => {
      console.log(`Sign the bot in: open ${data.verification_uri} and enter the code ${data.user_code}`)
      console.log('Use the Microsoft account the bot plays with. You only need to do this once.')
    },
    // We report errors ourselves, with clearer messages.
    hideErrors: true
  })
  bot.loadPlugin(pathfinder)

  bot.on('kicked', (reason) => console.log(`Kicked from the server: ${explainKick(reason)}`))
  return new Promise((resolve, reject) => {
    // Until the bot is in, a connection error means connecting failed.
    // A kick before spawning only ends the connection, so treat that as failing too.
    const endedEarly = (reason: string) => reject(new Error(`Disconnected before joining (${reason}).`))
    bot.once('error', reject)
    bot.once('end', endedEarly)
    bot.once('spawn', () => {
      bot.removeListener('error', reject)
      bot.removeListener('end', endedEarly)
      bot.on('error', (err) => console.error('Bot error:', err.message))
      bot.on('end', (reason) => options.onDisconnect(reason))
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
  private replyTo: string | null = null

  constructor (bot: Bot) {
    this.bot = bot
  }

  get username (): string { return this.bot.username }
  get version (): string { return this.bot.version }

  chat (message: string): void {
    // Server commands always go out as they are.
    if (this.replyTo && !message.startsWith('/')) this.bot.whisper(this.replyTo, message)
    else this.bot.chat(message)
  }

  replyPrivately (username: string | null): void {
    this.replyTo = username
  }

  onChat (handler: (username: string, message: string, channel: ChatChannel) => void): void {
    this.bot.on('chat', (username, message) => {
      if (username !== this.bot.username) handler(username, message, 'public')
    })
    this.bot.on('whisper', (username, message) => {
      if (username !== this.bot.username) handler(username, message, 'whisper')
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

  async openChest (p: Pos): Promise<ChestSession> {
    const block = this.bot.blockAt(vec(p))
    if (!block) throw new Error('That block is not loaded')
    const chest = await this.bot.openContainer(block) as Chest
    return new MineflayerChest(this.bot, chest)
  }

  async craft (name: string, tablePos: Pos): Promise<void> {
    const type = this.bot.registry.itemsByName[name]?.id
    if (type === undefined) throw new Error(`Unknown item ${name}`)
    const table = this.bot.blockAt(vec(tablePos))
    if (!table) throw new Error('The crafting table is not loaded')
    const recipe = this.bot.recipesFor(type, null, 1, table)[0]
    if (!recipe) throw new Error(`No recipe for ${name} with what I have`)
    await this.bot.craft(recipe, 1, table)
  }

  playerPosition (username: string): Pos | null {
    const entity = this.bot.players[username]?.entity
    return entity ? pos(entity.position) : null
  }

  async goto (target: Pos, range: number, signal: AbortSignal): Promise<void> {
    // A stop() asked for while standing still stays pending in the pathfinder
    // and would cancel this walk right away. Setting a goal clears it.
    this.bot.pathfinder.setGoal(null)
    const onAbort = () => this.stopMoving()
    signal.addEventListener('abort', onAbort)
    try {
      await this.bot.pathfinder.goto(new goals.GoalNear(target.x, target.y, target.z, range))
    } finally {
      signal.removeEventListener('abort', onAbort)
    }
  }

  // pathfinder.stop() only takes effect at the next step of a walk. Called
  // while standing still, it would cancel the next walk instead.
  stopMoving (): void {
    if (this.bot.pathfinder.isMoving()) this.bot.pathfinder.stop()
    else this.bot.pathfinder.setGoal(null)
  }
  clearControls (): void { this.bot.clearControlStates() }
}

// Mineflayer numbers a chest window's slots as: chest slots first, then the
// bot's main inventory (inventory slot 9 = window.inventoryStart), then the hotbar.
class MineflayerChest implements ChestSession {
  private readonly bot: Bot
  private readonly window: Chest

  constructor (bot: Bot, window: Chest) {
    this.bot = bot
    this.window = window
  }

  items (): InventoryItem[] {
    return this.window.containerItems().map(toItem)
  }

  emptySlots (): number {
    let empty = 0
    for (let slot = 0; slot < this.window.inventoryStart; slot++) {
      if (!this.window.slots[slot]) empty++
    }
    return empty
  }

  async depositAll (name: string): Promise<number> {
    const type = this.bot.registry.itemsByName[name]?.id
    if (type === undefined) return 0
    const before = this.countInInventory(type)
    if (before === 0) return 0
    try {
      await this.window.deposit(type, null, before)
    } catch {
      // The chest filled up part way. Report what actually moved.
    }
    return before - this.countInInventory(type)
  }

  async depositSlot (inventorySlot: number): Promise<boolean> {
    const dest = this.window.firstEmptyContainerSlot()
    if (dest === null) return false
    await this.bot.moveSlotItem(this.toWindowSlot(inventorySlot), dest)
    return true
  }

  async withdrawSlot (chestSlot: number): Promise<boolean> {
    const dest = this.window.firstEmptyInventorySlot()
    if (dest === null) return false
    await this.bot.moveSlotItem(chestSlot, dest)
    return true
  }

  async withdraw (name: string, count: number): Promise<number> {
    const type = this.bot.registry.itemsByName[name]?.id
    if (type === undefined) return 0
    const available = this.window.containerItems()
      .filter((item) => item.type === type)
      .reduce((sum, item) => sum + item.count, 0)
    const wanted = Math.min(available, count)
    if (wanted === 0) return 0
    const before = this.countInInventory(type)
    try {
      await this.window.withdraw(type, null, wanted)
    } catch {
      // The inventory filled up part way. Report what actually moved.
    }
    return this.countInInventory(type) - before
  }

  close (): void {
    this.bot.closeWindow(this.window)
  }

  private toWindowSlot (inventorySlot: number): number {
    return this.window.inventoryStart + (inventorySlot - 9)
  }

  private countInInventory (type: number): number {
    return this.window.itemsRange(this.window.inventoryStart, this.window.inventoryEnd)
      .filter((item) => item.type === type)
      .reduce((sum, item) => sum + item.count, 0)
  }
}
