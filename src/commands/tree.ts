import { saveLayout } from '../layout/store.ts'
import { coords } from './args.ts'
import { defineCommand, type CommandContext } from './types.ts'

// "tree x y z" and "tree-stand x y z" name places for the tree chore and save
// them in base.json.
function remember (cc: CommandContext, key: 'treeSpot' | 'treeStand', pos: { x: number, y: number, z: number }): void {
  cc.ctx.layout[key] = pos
  saveLayout(cc.ctx.config.layoutFile, cc.ctx.layout)
}

export const tree = defineCommand({
  name: 'tree',
  usage: 'tree x y z',
  description: 'Set the block where the sapling grows (Targeted Block from F3)',
  args: coords,
  async execute (cc, pos) {
    remember(cc, 'treeSpot', pos)
    cc.reply(`Got it, the tree grows at ${pos.x} ${pos.y} ${pos.z}. Type "trees" to have me tend it.`)
  }
})

export const treeStand = defineCommand({
  name: 'tree-stand',
  usage: 'tree-stand x y z',
  description: 'Set where I stand to tend the tree (the block my feet are in)',
  args: coords,
  async execute (cc, pos) {
    remember(cc, 'treeStand', pos)
    cc.reply(`Got it, I'll stand at ${pos.x} ${pos.y} ${pos.z} to tend the tree.`)
  }
})
