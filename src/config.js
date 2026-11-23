const path = require('node:path')

require('dotenv').config({ path: path.join(__dirname, '..', '.env'), quiet: true })

const config = {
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

module.exports = config
