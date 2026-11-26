import path from 'node:path'
import dotenv from 'dotenv'

const repoRoot = path.join(import.meta.dirname, '..')

export interface Config {
  host: string
  port: number
  version: string
  username: string
  owner: string
  layoutFile: string
  eventLogFile: string
}

export function loadConfig (): Config {
  dotenv.config({ path: path.join(repoRoot, '.env'), quiet: true })

  const config: Config = {
    host: process.env.MC_HOST || 'localhost',
    port: Number(process.env.MC_PORT || 25565),
    version: process.env.MC_VERSION || '26.1',
    username: process.env.BOT_USERNAME || 'Skybot',
    owner: process.env.OWNER || '',
    layoutFile: path.resolve(repoRoot, process.env.LAYOUT_FILE || 'base.json'),
    eventLogFile: path.resolve(repoRoot, process.env.EVENT_LOG_FILE || 'logs/events.jsonl')
  }

  if (!config.owner || config.owner === 'YourName') {
    throw new Error('Set OWNER in .env to your in-game name, so the bot knows whose commands to follow.')
  }

  return config
}
