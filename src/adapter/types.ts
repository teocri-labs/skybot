// Plain data types shared across layers. Nothing here depends on Mineflayer,
// so the rest of the code never sees Mineflayer's own types.

export interface Pos {
  x: number
  y: number
  z: number
}

export interface InventoryItem {
  name: string
  count: number
  stackSize: number
  slot: number
  // Uses left before the item breaks, or null for items without durability.
  durabilityLeft: number | null
  maxDurability: number | null
}

export interface BlockInfo {
  name: string
  pos: Pos
}

export function posKey (p: Pos): string {
  return `${p.x},${p.y},${p.z}`
}

export function distance (a: Pos, b: Pos): number {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)
}

export function blockCenter (p: Pos): Pos {
  return { x: p.x + 0.5, y: p.y + 0.5, z: p.z + 0.5 }
}
