const mineflayer = require('mineflayer')
const { pathfinder, Movements } = require('mineflayer-pathfinder')
const config = require('./config')
const { handleCommand } = require('./commands')

const bot = mineflayer.createBot({
  host: config.host,
  port: config.port,
  version: config.version,
  username: config.username,
  auth: 'offline'
})

bot.loadPlugin(pathfinder)

bot.once('spawn', () => {
  // Skyblock rules for walking: never dig, never place blocks, never jump gaps.
  // One wrong step on an island means falling into the void.
  const movements = new Movements(bot)
  movements.canDig = false
  movements.allow1by1towers = false
  movements.allowParkour = false
  movements.allowSprinting = false
  movements.scafoldingBlocks = []
  movements.maxDropDown = 2
  bot.pathfinder.setMovements(movements)

  console.log(`${bot.username} joined ${config.host}:${config.port} (${bot.version}).`)
  bot.chat(`Hi ${config.owner}! Type "help" to see what I can do.`)
})

bot.on('chat', (username, message) => {
  if (username === bot.username) return
  if (username !== config.owner) return
  handleCommand(bot, config, message.trim()).catch((err) => {
    console.error(err)
    bot.chat(`Something went wrong: ${err.message}`)
  })
})

bot.on('kicked', (reason) => console.log('Kicked from the server:', JSON.stringify(reason)))
bot.on('error', (err) => console.error('Bot error:', err.message))
bot.on('end', (reason) => {
  console.log(`Disconnected (${reason}).`)
  process.exit(0)
})
