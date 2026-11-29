// Expected failures are returned as values, not thrown, so the halt path can
// always say why the bot stopped. Exceptions are for real bugs.

export type FailureReason =
  | 'cancelled'
  | 'inventory_full'
  | 'no_pickaxe'
  | 'pickaxe_worn'
  | 'generator_not_found'
  | 'generator_idle'
  | 'out_of_reach'
  | 'dig_failed'
  | 'player_not_visible'
  | 'no_path'
  | 'area_not_loaded'
  | 'area_not_empty'
  | 'low_health'
  | 'busy'
  | 'invalid_args'
  | 'unexpected_error'
  | 'chest_full'
  | 'chest_unavailable'
  | 'no_spare_pickaxe'
  | 'chest_not_found'
  | 'no_ingredients'
  | 'craft_failed'
  | 'tree_spot_missing'
  | 'no_sapling'
  | 'place_failed'
  | 'no_stand_spot'

export type Result<T = void> =
  | { ok: true, value: T }
  | { ok: false, reason: FailureReason, detail?: string }

export type Failure = Extract<Result<never>, { ok: false }>

export function ok (): Result<void>
export function ok<T> (value: T): Result<T>
export function ok<T> (value?: T): Result<T | undefined> {
  return { ok: true, value }
}

export function fail (reason: FailureReason, detail?: string): Failure {
  return detail === undefined ? { ok: false, reason } : { ok: false, reason, detail }
}

// What the bot says in chat for each reason.
const MESSAGES: Record<FailureReason, string> = {
  cancelled: 'you asked me to stop',
  inventory_full: 'my inventory is full',
  no_pickaxe: 'I don\'t have a pickaxe',
  pickaxe_worn: 'my pickaxe is about to break. Give me a new one and try again',
  generator_not_found: 'I can\'t see a generator. Put me next to a cobblestone block that has lava beside it',
  generator_idle: 'no new cobblestone formed for 30 seconds. Is the generator still working?',
  out_of_reach: 'that\'s out of my reach',
  dig_failed: 'I couldn\'t mine the block',
  player_not_visible: 'I can\'t see you. Come closer and try again',
  no_path: 'I couldn\'t find a safe path',
  area_not_loaded: 'I can\'t see that area from here',
  area_not_empty: 'there are blocks in the way. Pick an empty spot, or add "force"',
  low_health: 'my health is low',
  busy: 'I\'m busy. Say "stop" first',
  invalid_args: 'I didn\'t understand that',
  unexpected_error: 'something went wrong',
  chest_full: 'the chest is full. Empty it or give me another one',
  chest_unavailable: 'I couldn\'t open the chest',
  chest_not_found: 'there\'s no chest in my reach',
  no_ingredients: 'I don\'t have what I need to craft that',
  craft_failed: 'I couldn\'t craft a pickaxe',
  tree_spot_missing: 'I don\'t know where the tree goes. Look at the block where the sapling should grow and type "tree x y z" with the Targeted Block numbers from F3',
  no_sapling: 'I have no oak sapling to plant. Put one in the chest or give me one',
  place_failed: 'I couldn\'t plant the sapling',
  no_stand_spot: 'I can\'t find a safe spot next to the tree to stand on. Pick one with "tree-stand x y z"',
  no_spare_pickaxe: 'my pickaxe is about to break and there\'s no spare in the chest. Put a pickaxe in the chest and say "mine" again'
}

export function describeFailure (failure: Failure): string {
  return failure.detail ? `${MESSAGES[failure.reason]} (${failure.detail})` : MESSAGES[failure.reason]
}
