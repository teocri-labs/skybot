// Wires everything together: config, connection, layout, events, runner, commands.

import { explainConnectError } from './adapter/disconnectReasons.ts'
import { connect } from './adapter/mineflayerAdapter.ts'
import { commands, dispatch } from './commands/registry.ts'
import type { CommandContext } from './commands/types.ts'
import { loadConfig } from './config.ts'
import type { BotContext } from './context.ts'
import { EventLogger } from './events/logger.ts'
import { loadLayout } from './layout/store.ts'
import { TaskRunner } from './tasks/index.ts'

async function main (): Promise<void> {
  const config = loadConfig()
  // Load the layout before connecting, so a broken base.json fails right away.
  const layout = loadLayout(config.layoutFile)
  const log = new EventLogger(config.eventLogFile)

  const bot = await connect({
    host: config.host,
    port: config.port,
    version: config.version,
    auth: config.auth,
    username: config.username,
    authCacheDir: config.authCacheDir,
    onDisconnect: (reason) => {
      log.emit({ type: 'disconnected', data: { reason } })
      console.log(`Disconnected (${reason}).`)
      process.exit(0)
    }
  })

  const ctx: BotContext = { bot, layout, log, config }
  const runner = new TaskRunner(ctx)
  const cc: CommandContext = {
    ctx,
    runner,
    commandNames: commands.map((c) => c.name),
    reply: (message) => bot.chat(message)
  }

  log.emit({ type: 'connected', data: { username: bot.username, version: bot.version } })
  console.log(`${bot.username} joined ${config.host}:${config.port} (${bot.version}).`)
  bot.chat(`Hi ${config.owner}! Type "help" to see what I can do.`)

  bot.onChat((username, message, channel) => {
    if (username !== config.owner) return
    // Answer the way the owner talks to the bot: by /msg or in public chat.
    bot.replyPrivately(channel === 'whisper' ? username : null)
    dispatch(cc, message).catch((err: Error) => {
      console.error(err)
      bot.chat(`Something went wrong: ${err.message}`)
    })
  })
}

main().catch((err: Error & { code?: string }) => {
  const host = process.env.MC_HOST || 'localhost'
  const port = Number(process.env.MC_PORT || 25565)
  console.error(explainConnectError(err, host, port))
  process.exit(1)
})
