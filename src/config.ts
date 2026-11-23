import path from 'node:path'
import dotenv from 'dotenv'

dotenv.config({ path: path.join(import.meta.dirname, '..', '.env'), quiet: true })

export interface Config {
  host: string
  port: number
  version: string
  username: string
  owner: string
}

export function loadConfig (): Config {
  const config: Config = {
    host: process.env.MC_HOST || 'localhost',
    port: Number(process.env.MC_PORT || 25565),
    version: process.env.MC_VERSION || '26.1',
    username: process.env.BOT_USERNAME || 'Skybot',
    owner: process.env.OWNER || ''
  }

  if (!config.owner || config.owner === 'YourName') {
    console.error('Set OWNER in .env to your in-game name, so the bot knows whose commands to follow.')
    process.exit(1)
  }

  return config
}
