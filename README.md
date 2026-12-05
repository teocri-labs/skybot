# Skybot

Skybot is a Minecraft Java Edition bot built with [Mineflayer](https://github.com/PrismarineJS/mineflayer) and TypeScript. It stays at a Skyblock base and takes care of repetitive chores so you don't have to.

## v1 goal: the cobblestone loop

- [x] Step 1: a dev server, a Skyblock world, and a bot that joins and answers chat commands
- [x] Step 2: mine cobblestone at a generator
- [x] Step 3: store the output in a nearby chest, and report in chat when it's full
- [x] Step 4: swap in a spare pickaxe before the current one breaks (from a chest in reach; walking to chests comes later), or craft a stone pickaxe at a crafting table in reach

More chores come after the cobble loop works reliably.

## Requirements

- Linux (tested for openSUSE Tumbleweed) with `curl` and `python3`
- [Node.js](https://nodejs.org) 22 or newer (`sudo zypper install nodejs`)
- Java, the version Minecraft 26.1 needs (the setup script checks it and tells you)
- Minecraft Java Edition 26.1 to join the dev server yourself (add a 26.1 installation in the launcher)

Mineflayer supports Minecraft up to **26.1**, so the dev server runs 26.1 even if you normally play a newer release.

## Getting started

### 1. Install the bot

```
npm install
cp .env.example .env
```

Open `.env` and set `OWNER` to your in-game name. The bot only takes commands from that player.

### 2. Set up the server

Pick one:

**With a Skyblock map** (for example the original Skyblock map from skyblock.net). Download the map's `.zip`, then:

```
scripts/setup-server.sh --world ~/Downloads/<the map>.zip
```

**With an empty void world**, where the bot builds a small test island for you (step 5):

```
scripts/setup-server.sh
```

The script downloads the official 26.1 server from Mojang, checks your Java, asks you to accept the Minecraft EULA, and writes the settings: offline mode (so the bot needs no Minecraft account), peaceful, and a void generator, so new chunks stay empty. The server only listens on your own computer (`127.0.0.1`), because offline mode lets anyone join under any name.

Older maps are upgraded when the server first loads them. Keep the original `.zip` as a backup.

### 3. Start the server

```
server/start.sh
```

Wait for the line that says `Done`. Leave this terminal open: it's the server console.

### 4. Start the bot

In a second terminal, from the repo folder:

```
npm start
```

The bot joins at the world spawn and says hi in chat. To stop it, press Ctrl+C.

### 5. Join and try it

Join `localhost` with Minecraft 26.1 (Multiplayer, then Direct Connection). Then in chat:

- `status` to check the bot is listening.
- `come` to have it walk over to you.
- **Void world only:** first run `op Skybot` in the server console, then type `build-island` in chat. The bot builds the test island and teleports both of you onto it.

**On a Skyblock map,** build the cobblestone generator yourself, the usual way: lava and water with a one-block gap between them where the cobble forms.

## Joining another server

The bot can join any server you're allowed to bring a bot to, such as a friend's server or one you rent. Ask the owner first: many servers ban bots.

### 1. Point the bot at it

In `.env`:

```
MC_HOST=play.example.net
MC_PORT=25565
MC_VERSION=auto
```

`MC_VERSION=auto` asks the server which version it runs. A domain with an SRV record works if you leave `MC_PORT` at 25565.

### 2. Online-mode servers need a Microsoft account

Most public and rented servers run in online mode. They kick offline bots with "Failed to verify username". The bot then needs **its own** Microsoft account that owns Minecraft Java. Using your account works, but whichever of you joins second kicks the other.

```
MC_AUTH=microsoft
BOT_USERNAME=bot-account@example.com
```

On the first `npm start`, the bot prints a link and a code. Open the link, enter the code, and sign in with the bot's account. The token is cached in `~/.config/skybot/auth`, outside the repo, so you only do this once. Delete that folder to sign out. Keep it private: anyone with it can play as the bot.

### 3. Versions newer than 26.1

Mineflayer speaks up to 26.1. For a newer server, pick one:

- **ViaVersion + ViaBackwards on the server** (best). The owner installs both plugins on Paper. 26.1 clients can then join a 26.3 server, and nothing changes for anyone else.
- **ViaProxy on your computer**, if the owner won't add plugins. It translates between the bot and the server. Download the jar from [ViaProxy's releases](https://github.com/ViaVersion/ViaProxy/releases), then:

  ```
  sudo zypper install java-21-openjdk
  mkdir -p ~/viaproxy && cd ~/viaproxy
  java -jar ViaProxy-*.jar config viaproxy.yml
  ```

  In `viaproxy.yml`, set the target address to the server and the target version to the server's version. Start it with `java -jar ViaProxy-*.jar cli` (see `--help`). Then point the bot at the proxy: `MC_HOST=localhost`, `MC_PORT=` the proxy's bind port, `MC_VERSION=26.1`. For an online-mode server, ViaProxy signs in with the bot's account, and the bot itself stays on `MC_AUTH=offline`.

Realms always run the newest version, so the bot can't join a Realm yet.

### 4. Server rules and permissions

- **Whitelist:** the owner runs `whitelist add <bot name>`.
- **Spawn protection:** players who aren't op can't break blocks within 16 blocks of the world spawn. Set up the generator farther away.
- **Land claims:** on servers with claim plugins, trust the bot on your claim (often `/trust <bot name>`).
- **AFK kicks and anti-cheat:** a bot standing still for hours can trip them. Ask the owner.
- **`build-island`** needs op. Leave it out on a shared server.

### 5. Talking to the bot by /msg

If the server changes how chat looks (for example `[Member] you: mine`), the bot can't read your commands in public chat. Send them by message instead: `/msg <bot name> mine`. The bot then answers by `/msg` too, until you talk to it in public chat again.

### If it gets kicked

The bot prints why, with a hint for the common cases: not whitelisted, wrong version, online mode, banned, server full.

## Reaching a server over Tailscale

[Tailscale](https://tailscale.com) puts your computers on one private network, even across houses. Use it to run the bot on your computer against a server on someone else's (or the other way round), with no port forwarding, and without putting an offline-mode server on the internet, where anyone could join under any name.

On each computer (openSUSE):

```
sudo zypper install tailscale
sudo systemctl enable --now tailscaled
sudo tailscale up
```

Sign in to the same tailnet on both, or have the server's owner share that one machine with you from the Tailscale admin console. Then find the server's address:

```
tailscale status
```

**On the bot's computer**, use the server's Tailscale name or its `100.x.y.z` address:

```
MC_HOST=server-pc
```

**On the server's computer**, the dev server only listens on `127.0.0.1`. To let the tailnet in, set its Tailscale address in `server/server.properties` and restart it:

```
server-ip=100.x.y.z
```

That keeps it off your home network and the internet. If the bot still gets "No answer", firewalld may be blocking it. Open the Minecraft port on the Tailscale interface only:

```
sudo firewall-cmd --permanent --zone=internal --add-interface=tailscale0
sudo firewall-cmd --permanent --zone=internal --add-port=25565/tcp
sudo firewall-cmd --reload
```

Players and the bot then join `100.x.y.z` (or the Tailscale name). Each player needs Tailscale too.

## Mining cobblestone

Give the bot a pickaxe, stand it next to your generator (within reach of the cobblestone block), and type `mine`. It looks for a cobblestone block with lava right beside it, remembers that spot, and mines it every time a new block forms. `status` shows how many blocks it has mined.

**Picking the block yourself.** If the bot picks the wrong block (for example part of your build, while the generator is empty), look at the right block, press F3, and read the "Targeted Block" numbers on the right. Then type `mine x y z` with those numbers. The bot saves that block to `base.json` and uses it for every plain `mine` after that, as long as it's in reach.

**With a chest in reach** (a chest or barrel the bot can open without walking), the bot also:

- **stores** everything except its tools every time it opens the chest: when its inventory fills up, and before every pickaxe swap. So the cobble you need to craft a new pickaxe is always in the chest.
- **swaps** a pickaxe that's down to its last 10 uses for the best pickaxe in the chest, and puts the worn one back so you can repair or reuse it
- **crafts** a stone pickaxe when there's no spare and a crafting table is in reach too. It takes 3 cobblestone and 2 sticks from its inventory or the chest. The cobble is usually there already, so you only need to put sticks in the chest.
- **waits** when it can't swap or craft: it says "Waiting for a pickaxe in the chest", checks every 5 seconds, and carries on by itself once you put one in (or sticks, with a crafting table). After 2 minutes it stops.

Type `store` to have it store right away. While mining, it stores at the next block and keeps going.

If you used `build-island`, it uses the storage and tools chests from `base.json` instead.

It stops by itself and tells you why when:

- the chest is full (or, without a chest, its inventory is full)
- its pickaxe is worn and no spare shows up in the chest within 2 minutes (or, without a chest, there's no spare in its inventory)
- no cobblestone forms for 30 seconds
- the generator or chest is out of reach

Calling it with `come` also stops the mining.

## Giving the bot a skin

In offline mode the bot has no Minecraft account, so the game shows it with the default Alex skin. A resource pack on your own Minecraft can replace that skin. Only your client changes, and players with their own skins look the same as before. It does replace Alex for any other skinless player too. With `MC_AUTH=microsoft` the bot shows its own account's skin instead.

1. Save the skin you want as `assets/resourcepacks/skybot-skin/skin.png`. It needs to be a 64x64 skin PNG, slim or classic arms both work. It stays out of git.
2. Run `npm run skin install`. It builds the pack, fits the arms to both Alex models, and copies it into `~/.minecraft/resourcepacks`. Set `MINECRAFT_DIR` first if your launcher uses another folder.
3. In Minecraft, go to Options, then Resource Packs, and move "skybot-skin" to the right.

`npm run skin uninstall` removes it again. If Minecraft marks the pack as made for another version, you can still turn it on.

## Chat commands

| Command | What it does |
| --- | --- |
| `help` | Lists the commands |
| `status` | Health, food, position, held item and durability, cobblestone count, free slots |
| `come` | Walks to you. It never digs, places blocks or jumps gaps, so it won't walk off the island |
| `mine [x y z]` | Mines the cobblestone generator next to it, over and over (see above). With `x y z` it mines that block and remembers it |
| `store` | Stores everything except tools in the chest in reach. While mining, it stores at the next block and keeps going |
| `stop` | Stops mining or walking |
| `build-island [x y z] [force]` | Builds the test island (default spot `0 64 0`). Needs op. It refuses if there are blocks in the way, unless you add `force` |

## The test island

A 9x9 grass island with a cobblestone generator, an oak tree, a storage chest, and a tools chest holding two spare stone pickaxes. The generator is a channel cut into the ground: lava on one end, water on the other, and a hole in between that catches the water. Lava runs into the gap next to the water and turns into cobblestone, which forms again each time it's mined.

## Development

Read [ARCHITECTURE.md](ARCHITECTURE.md) before adding a command, task or action. In short:

```
src/commands/  one file per chat command; starts and stops tasks
src/tasks/     long-running behaviours (mineCobble, goToOwner, buildIsland) and the task runner
src/actions/   small steps that return results instead of throwing, plus the shared halt path
src/adapter/   the only code that imports Mineflayer
src/layout/    base.json schema and loading
src/events/    event types and the JSON-lines event log (logs/events.jsonl)
```

- `npm start` runs the bot straight from the TypeScript source (with `tsx`, no build step).
- `npm test` runs the tests against a fake bot, without a server.
- `npm run lint:deps` checks the layer rules.
- `npm run check` runs the type check, the layer rules and the tests.

`build-island` writes the island's layout to `base.json`, and `mine` uses the generator from there when it's in reach.
