import type { BlockInfo, InventoryItem, Pos } from './types.ts'

// Everything the bot can do or know, in our own words. The Mineflayer
// version lives in mineflayerAdapter.ts, and tests use a fake one.
// Moving to a new Minecraft version should only touch this folder.
export interface BotAdapter {
  readonly username: string
  readonly version: string

  // Chat
  chat (message: string): void
  onChat (handler: (username: string, message: string) => void): void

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

  // Other players
  playerPosition (username: string): Pos | null

  // Movement. goto rejects if no safe path exists or the signal aborts.
  goto (target: Pos, range: number, signal: AbortSignal): Promise<void>
  stopMoving (): void
  clearControls (): void
}
