import type { BotAdapter } from './adapter/botAdapter.ts'
import type { Config } from './config.ts'
import type { EventLogger } from './events/logger.ts'
import type { BaseLayout } from './layout/schema.ts'

// Everything one bot needs, passed around explicitly. No globals:
// a second bot is just a second BotContext.
export interface BotContext {
  bot: BotAdapter
  layout: BaseLayout
  log: EventLogger
  config: Config
}
