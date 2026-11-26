// The cobblestone mining loop.
//
// Stand the bot next to a cobblestone generator and type "mine". It looks for
// a cobblestone block with lava right next to it (that's what a generator
// looks like), remembers that spot, and mines it every time a new block forms.
//
// It stops by itself, and says why in chat, when:
// - its inventory has no room for more cobblestone
// - it has no pickaxe, or its pickaxe is about to break
// - no new cobblestone forms for a while (the generator may be broken)
// - the spot is out of reach (someone moved the bot)

import type { Bot } from 'mineflayer'
import type { Block } from 'prismarine-block'
import type { Item } from 'prismarine-item'
import { Vec3 } from 'vec3'

// How far away the bot looks for a generator.
const SEARCH_RADIUS = 4
// How far the bot can reach to mine.
const REACH = 4.5
// Stop before the pickaxe gets this low, so it never actually breaks.
const MIN_PICKAXE_DURABILITY = 10
// How long to wait for new cobblestone before giving up.
const GENERATOR_TIMEOUT_MS = 30_000
// What a generator can make. Lava flowing onto water makes stone instead.
const MINEABLE = new Set(['cobblestone', 'stone'])
const OUTPUT_ITEMS = new Set(['cobblestone'])

export class Miner {
  private readonly bot: Bot
  private spot: Vec3 | null = null
  private running = false
  private minedThisRun = 0

  constructor (bot: Bot) {
    this.bot = bot
  }

  get isRunning (): boolean {
    return this.running
  }

  get mined (): number {
    return this.minedThisRun
  }

  async start (): Promise<void> {
    if (this.running) {
      this.bot.chat('I\'m already mining.')
      return
    }

    const block = this.findGenerator()
    if (!block) {
      this.bot.chat(`I can't see a generator. Put me next to a cobblestone block that has lava beside it, then say "mine" again.`)
      return
    }

    this.spot = block.position.clone()
    this.running = true
    this.minedThisRun = 0
    this.bot.chat(`Found the generator at ${this.spot.x} ${this.spot.y} ${this.spot.z}. Mining!`)

    try {
      await this.loop()
    } catch (err) {
      this.stop(`something went wrong (${(err as Error).message}).`)
    } finally {
      this.running = false
    }
  }

  stop (reason?: string): void {
    if (!this.running) return
    this.running = false
    this.bot.stopDigging()
    this.bot.chat(`Stopped mining after ${this.minedThisRun} blocks${reason ? `: ${reason}` : '.'}`)
  }

  private async loop (): Promise<void> {
    const spot = this.spot!
    let lastMinedAt = Date.now()

    while (this.running) {
      const problem = await this.getReady(spot)
      if (problem) {
        this.stop(problem)
        return
      }

      const block = this.bot.blockAt(spot)
      if (block && MINEABLE.has(block.name)) {
        await this.mineBlock(block)
        if (!this.running) return
        lastMinedAt = Date.now()
        continue
      }

      if (Date.now() - lastMinedAt > GENERATOR_TIMEOUT_MS) {
        this.stop('no new cobblestone formed for 30 seconds. Is the generator still working?')
        return
      }
      await this.waitForChange(spot, 1000)
    }
  }

  private async mineBlock (block: Block): Promise<void> {
    try {
      await this.bot.dig(block, true)
      if (this.running) this.minedThisRun++
    } catch (err) {
      // Digging is cancelled when we stop, which isn't an error.
      if (this.running) this.stop(`I couldn't mine the block (${(err as Error).message}).`)
    }
  }

  // Equips the best pickaxe for the job. Returns why the bot can't keep
  // mining, or null if it's good to go.
  private async getReady (spot: Vec3): Promise<string | null> {
    const distance = this.bot.entity.position.offset(0, this.bot.entity.height * 0.9, 0)
      .distanceTo(spot.offset(0.5, 0.5, 0.5))
    if (distance > REACH) return 'the generator is out of my reach.'

    if (!this.hasRoomForOutput()) return 'my inventory is full.'

    const pickaxe = this.bestPickaxe()
    if (!pickaxe) {
      const all = this.bot.inventory.items().filter(isPickaxe)
      return all.length === 0
        ? 'I don\'t have a pickaxe.'
        : 'my pickaxe is about to break. Give me a new one and say "mine" again.'
    }
    if (this.bot.heldItem?.slot !== pickaxe.slot) {
      await this.bot.equip(pickaxe, 'hand')
    }
    return null
  }

  private hasRoomForOutput (): boolean {
    if (this.bot.inventory.emptySlotCount() > 0) return true
    return this.bot.inventory.items().some((item) => OUTPUT_ITEMS.has(item.name) && item.count < item.stackSize)
  }

  // The usable pickaxe with the most durability left.
  private bestPickaxe (): Item | null {
    const usable = this.bot.inventory.items()
      .filter(isPickaxe)
      .filter((item) => durabilityLeft(item) > MIN_PICKAXE_DURABILITY)
    usable.sort((a, b) => durabilityLeft(b) - durabilityLeft(a))
    return usable[0] ?? null
  }

  // The nearest cobblestone (or stone) block with lava right next to it.
  private findGenerator (): Block | null {
    const found = this.bot.findBlocks({
      matching: (block) => MINEABLE.has(block.name),
      maxDistance: SEARCH_RADIUS,
      count: 20
    })
    for (const pos of found) {
      const block = this.bot.blockAt(pos)
      if (block && this.touchesLava(pos) && this.bot.canDigBlock(block)) return block
    }
    return null
  }

  private touchesLava (pos: Vec3): boolean {
    const sides = [new Vec3(1, 0, 0), new Vec3(-1, 0, 0), new Vec3(0, 1, 0), new Vec3(0, -1, 0), new Vec3(0, 0, 1), new Vec3(0, 0, -1)]
    return sides.some((side) => this.bot.blockAt(pos.plus(side))?.name === 'lava')
  }

  // Resolves when the block at pos changes, or after timeoutMs.
  private waitForChange (pos: Vec3, timeoutMs: number): Promise<void> {
    return new Promise((resolve) => {
      // mineflayer emits "blockUpdate:(x, y, z)" for each changed block.
      const event = `blockUpdate:${pos}` as 'blockUpdate'
      const done = () => {
        clearTimeout(timer)
        this.bot.removeListener(event, done)
        resolve()
      }
      const timer = setTimeout(done, timeoutMs)
      this.bot.on(event, done)
    })
  }
}

function isPickaxe (item: Item): boolean {
  return item.name.endsWith('_pickaxe')
}

function durabilityLeft (item: Item): number {
  return (item.maxDurability ?? 0) - (item.durabilityUsed ?? 0)
}
