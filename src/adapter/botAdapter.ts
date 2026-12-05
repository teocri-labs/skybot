import type { BlockInfo, InventoryItem, Pos } from './types.ts'

// An open chest (or barrel). Container slots are numbered from 0.
// Inventory slots use the same numbers as BotAdapter.items().
export interface ChestSession {
  items (): InventoryItem[]
  emptySlots (): number
  // Moves every item with this name from the inventory into the chest, as far
  // as it fits. Returns how many moved.
  depositAll (name: string): Promise<number>
  // Moves one inventory slot into an empty chest slot. false if the chest is full.
  depositSlot (inventorySlot: number): Promise<boolean>
  // Moves one chest slot into the inventory. false if the inventory is full.
  withdrawSlot (chestSlot: number): Promise<boolean>
  // Moves up to count items with this name from the chest into the inventory.
  // Returns how many moved.
  withdraw (name: string, count: number): Promise<number>
  close (): void
}

// How a chat message reached the bot: in public chat, or by /msg.
export type ChatChannel = 'public' | 'whisper'

// Everything the bot can do or know, in our own words. The Mineflayer
// version lives in mineflayerAdapter.ts, and tests use a fake one.
// Moving to a new Minecraft version should only touch this folder.
export interface BotAdapter {
  readonly username: string
  readonly version: string

  // Chat
  // Says something in chat, or by /msg to the player set with replyPrivately.
  chat (message: string): void
  // null goes back to public chat.
  replyPrivately (username: string | null): void
  onChat (handler: (username: string, message: string, channel: ChatChannel) => void): void

  // The bot itself
  position (): Pos
  eyePosition (): Pos
  health (): number
  food (): number

  // Inventory
  items (): InventoryItem[]
  heldItem (): InventoryItem | null
  emptySlots (): number
  equip (slot: number): Promise<void>

  // World
  // null means the block isn't loaded, so the bot can't know what's there.
  blockAt (pos: Pos): BlockInfo | null
  findBlocks (names: ReadonlySet<string>, maxDistance: number, count: number): Pos[]
  canDig (pos: Pos): boolean
  dig (pos: Pos): Promise<void>
  stopDigging (): void
  // Resolves when the block at pos changes, after timeoutMs, or on abort.
  waitForBlockChange (pos: Pos, timeoutMs: number, signal: AbortSignal): Promise<void>

  // Containers. Rejects if the block isn't a container or can't be opened.
  openChest (pos: Pos): Promise<ChestSession>

  // Crafts one of the item at the crafting table at tablePos, from what's in
  // the inventory. Rejects if there's no recipe for it with these ingredients.
  craft (name: string, tablePos: Pos): Promise<void>

  // Other players
  playerPosition (username: string): Pos | null

  // Movement. goto rejects if no safe path exists or the signal aborts.
  goto (target: Pos, range: number, signal: AbortSignal): Promise<void>
  stopMoving (): void
  clearControls (): void
}
