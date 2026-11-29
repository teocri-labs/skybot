// Finds and runs chat commands. To add one, create a file in this folder and
// list it below.

import { buildIsland } from './buildIsland.ts'
import { come } from './come.ts'
import { crafted } from './crafted.ts'
import { help } from './help.ts'
import { mine } from './mine.ts'
import { status } from './status.ts'
import { stop } from './stop.ts'
import { store } from './store.ts'
import { tree, treeStand } from './tree.ts'
import { trees } from './trees.ts'
import type { Command, CommandContext } from './types.ts'

export const commands: Command<any>[] = [help, status, come, mine, store, crafted, trees, tree, treeStand, stop, buildIsland]

// Runs a chat message as a command. Normal chat that isn't a command is ignored.
export async function dispatch (cc: CommandContext, message: string): Promise<void> {
  const [name, ...words] = message.trim().toLowerCase().split(/\s+/)
  const command = commands.find((c) => c.name === name)
  if (!command) return

  cc.ctx.log.emit({ type: 'command_received', data: { username: cc.ctx.config.owner, command: command.name, args: words } })

  const parsed = command.args.safeParse(words)
  if (!parsed.success) {
    cc.reply(`Usage: ${command.usage}`)
    return
  }
  await command.execute(cc, parsed.data)
}
