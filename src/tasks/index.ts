// Every task the bot knows. A future AI planner would pick from this list
// by name, description and args schema.

import { buildIsland } from './buildIsland.ts'
import { goToOwner } from './goToOwner.ts'
import { mineCobble } from './mineCobble.ts'
import { storeInChest } from './storeInChest.ts'
import { tendTree } from './tendTree.ts'
import type { Task } from './types.ts'

export { buildIsland, goToOwner, mineCobble, storeInChest, tendTree }
export { TaskRunner } from './runner.ts'
export { describeStatus } from './status.ts'
export type { Task } from './types.ts'
// Commands describe failures without importing actions directly.
export { describeFailure } from '../actions/result.ts'

export const allTasks: Task<any>[] = [mineCobble, tendTree, storeInChest, goToOwner, buildIsland]
