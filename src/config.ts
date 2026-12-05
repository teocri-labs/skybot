import os from 'node:os'
import path from 'node:path'
import dotenv from 'dotenv'

const repoRoot = path.join(import.meta.dirname, '..')

export interface Config {
  host: string
  port: number
  // false: ask the server (MC_VERSION=auto).
  version: string | false
  auth: 'offline' | 'microsoft'
  username: string
  authCacheDir: string
  owner: string
  layoutFile: string
  eventLogFile: string
}

export function loadConfig (): Config {
  dotenv.config({ path: path.join(repoRoot, '.env'), quiet: true })

  const auth = process.env.MC_AUTH || 'offline'
  if (auth !== 'offline' && auth !== 'microsoft') {
    throw new Error(`MC_AUTH must be offline or microsoft, not "${auth}".`)
  }
  const version = process.env.MC_VERSION || '26.1'
  const configHome = process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config')

  const config: Config = {
    host: process.env.MC_HOST || 'localhost',
    port: Number(process.env.MC_PORT || 25565),
    version: version === 'auto' ? false : version,
    auth,
    username: process.env.BOT_USERNAME || 'Skybot',
    // Outside the repo, so sign-in tokens never end up in git.
    authCacheDir: path.resolve(process.env.AUTH_CACHE_DIR || path.join(configHome, 'skybot', 'auth')),
    owner: process.env.OWNER || '',
    layoutFile: path.resolve(repoRoot, process.env.LAYOUT_FILE || 'base.json'),
    eventLogFile: path.resolve(repoRoot, process.env.EVENT_LOG_FILE || 'logs/events.jsonl')
  }

  if (!config.owner || config.owner === 'YourName') {
    throw new Error('Set OWNER in .env to your in-game name, so the bot knows whose commands to follow.')
  }

  return config
}
