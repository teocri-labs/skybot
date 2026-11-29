// Every event the bot can emit. Chat replies, the log file, tests and a
// future AI planner all read these, so treat this file as a shared contract.

import type { Pos } from '../adapter/types.ts'

export type BotEvent =
  | { type: 'connected', data: { username: string, version: string } }
  | { type: 'disconnected', data: { reason: string } }
  | { type: 'command_received', data: { username: string, command: string, args: string[] } }
  | { type: 'task_started', task: string, data: { args: unknown } }
  | { type: 'task_finished', task: string, data: { summary: string } }
  | { type: 'halted', task?: string, data: { reason: string, detail?: string } }
  | { type: 'generator_found', task: string, data: { pos: Pos, source: 'command' | 'layout' | 'search' } }
  | { type: 'block_mined', task: string, data: { block: string, total: number } }
  | { type: 'tool_equipped', task: string, data: { item: string, durabilityLeft: number | null } }
  | { type: 'layout_saved', task: string, data: { path: string } }
  | { type: 'chest_found', task: string, data: { pos: Pos, role: 'storage' | 'tools', source: 'layout' | 'search' } }
  | { type: 'items_stored', task: string, data: { count: number, chest: Pos } }
  | { type: 'pickaxe_swapped', task: string, data: { durabilityLeft: number | null, chest: Pos } }
  | { type: 'tree_chopped', task: string, data: { logs: number, tooHigh: number } }
  | { type: 'sapling_planted', task: string, data: { pos: Pos } }
  | { type: 'drops_collected', task: string, data: { count: number } }
  // One craft at a crafting table: what it made and what it used up.
  | { type: 'crafted', task: string, data: { made: Record<string, number>, used: Record<string, number>, table: Pos } }

export type EventType = BotEvent['type']

// An event as written to the log, with its timestamp.
export type LoggedEvent = BotEvent & { t: string }
