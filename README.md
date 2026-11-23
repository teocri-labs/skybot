# Skybot

Skybot is a Minecraft Java Edition bot built with [Mineflayer](https://github.com/PrismarineJS/mineflayer) (Node.js). It stays at a Skyblock base and takes care of repetitive chores so you don't have to.

## v1 goal: the cobblestone loop

- [x] Step 1: a dev server, a test island, and a bot that joins and answers chat commands
- [ ] Step 2: mine cobblestone at a generator
- [ ] Step 3: store the output in a nearby chest, and report in chat when it's full
- [ ] Step 4: swap in a spare pickaxe before the current one breaks

More chores come after the cobble loop works reliably.

## Requirements

- Windows with PowerShell (the server setup script is for Windows)
- [Node.js](https://nodejs.org) 22 or newer
- Java, the version Minecraft 26.1 needs (the setup script checks it and tells you)
- Minecraft Java Edition 26.1 to join the dev server yourself

Mineflayer supports Minecraft up to **26.1**, so the dev server runs 26.1 even if you normally play a newer release.

## Getting started

1. **Install the bot's dependencies** (from the repo folder):

   ```
   npm install
   ```

2. **Set up the dev server.** This downloads the official 26.1 server, asks you to accept the Minecraft EULA, and creates an empty void world in offline mode:

   ```
   powershell -ExecutionPolicy Bypass -File scripts\setup-server.ps1
   ```

   The server only listens on your own computer (`server-ip=127.0.0.1`), because offline mode lets anyone join under any name.

3. **Start the server** with `server\start.cmd` and wait for `Done`.

4. **Configure the bot.** Copy `.env.example` to `.env` and set `OWNER` to your in-game name.

5. **Start the bot** in a second terminal:

   ```
   npm start
   ```

6. **Give the bot op** in the server console (needed for `build-island`):

   ```
   op Skybot
   ```

7. **Join** `localhost` with Minecraft 26.1 and type `build-island` in chat. The bot builds the test island, teleports both of you onto it, and is ready.

## Chat commands

The bot only listens to the player named in `OWNER`.

| Command | What it does |
| --- | --- |
| `help` | Lists the commands |
| `status` | Health, food, position, held item and durability, cobblestone count, free slots |
| `come` | Walks to you. It never digs, places blocks or jumps gaps, so it won't walk off the island |
| `stop` | Stops walking |
| `build-island [x y z]` | Builds the test island at the given spot (default `0 64 0`). Needs op |

## The test island

A 9x9 grass island with a cobblestone generator, an oak tree, a storage chest, and a tools chest holding two spare stone pickaxes. The generator is a channel cut into the ground: lava on one end, water on the other, and a hole in between that catches the water. Lava runs into the gap next to the water and turns into cobblestone, which forms again each time it's mined.
