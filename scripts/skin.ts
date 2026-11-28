// Builds and installs the client resource pack that gives Skybot a skin.
//
//   npm run skin install     build the pack and copy it into Minecraft
//   npm run skin uninstall   remove it again
//
// Minecraft picks a default skin for players without an account, and the bot
// always gets Alex. So the pack replaces both Alex textures (slim and classic
// arms) with assets/resourcepacks/skybot-skin/skin.png. Only your client
// changes, and other players with their own skins look the same as before.
//
// The skin's arms are converted to fit each model: a 3-pixel (slim) skin gets
// its arms widened to 4 pixels for the classic model, and the other way round.
//
// Set MINECRAFT_DIR if your launcher doesn't use ~/.minecraft.

import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { PNG } from 'pngjs'

const PACK_NAME = 'skybot-skin'
const MARKER = '.skybot-pack'
const repoRoot = path.join(import.meta.dirname, '..')
const sourceDir = path.join(repoRoot, 'assets', 'resourcepacks', PACK_NAME)
const buildDir = path.join(repoRoot, 'build', 'resourcepacks', PACK_NAME)
const minecraftDir = process.env.MINECRAFT_DIR || path.join(os.homedir(), '.minecraft')
const installDir = path.join(minecraftDir, 'resourcepacks', PACK_NAME)

// Where each face of an arm sits in a 64x64 skin, relative to the arm's corner,
// for slim (3 pixels wide) and classic (4 pixels wide) arms.
type Face = { x: number, y: number, w: number, h: number }
const SLIM_FACES: Face[] = [
  { x: 4, y: 0, w: 3, h: 4 }, { x: 7, y: 0, w: 3, h: 4 }, // top, bottom
  { x: 0, y: 4, w: 4, h: 12 }, { x: 4, y: 4, w: 3, h: 12 }, // outer side, front
  { x: 7, y: 4, w: 4, h: 12 }, { x: 11, y: 4, w: 3, h: 12 } // inner side, back
]
const WIDE_FACES: Face[] = [
  { x: 4, y: 0, w: 4, h: 4 }, { x: 8, y: 0, w: 4, h: 4 },
  { x: 0, y: 4, w: 4, h: 12 }, { x: 4, y: 4, w: 4, h: 12 },
  { x: 8, y: 4, w: 4, h: 12 }, { x: 12, y: 4, w: 4, h: 12 }
]
// Right arm, right sleeve, left arm, left sleeve.
const ARM_CORNERS = [{ x: 40, y: 16 }, { x: 40, y: 32 }, { x: 32, y: 48 }, { x: 48, y: 48 }]

function readSkin (file: string): PNG {
  if (!fs.existsSync(file)) {
    throw new Error(`Put the skin you want at ${path.relative(repoRoot, file)} (a 64x64 PNG) and run this again.`)
  }
  const png = PNG.sync.read(fs.readFileSync(file))
  if (png.width !== 64 || png.height !== 64) {
    throw new Error(`The skin must be 64x64 pixels, but it's ${png.width}x${png.height}.`)
  }
  return png
}

function alphaAt (png: PNG, x: number, y: number): number {
  return png.data[(y * png.width + x) * 4 + 3]
}

// Slim skins leave the 4th column of each arm empty.
function isSlim (png: PNG): boolean {
  for (let y = 20; y < 32; y++) {
    if (alphaAt(png, 54, y) || alphaAt(png, 55, y)) return false
  }
  for (let y = 16; y < 20; y++) {
    if (alphaAt(png, 50, y) || alphaAt(png, 51, y)) return false
  }
  return true
}

// Copies each arm face from one arm layout to the other. Widening repeats the
// middle column, narrowing drops it.
function convertArms (src: PNG, from: Face[], to: Face[]): PNG {
  const out = new PNG({ width: 64, height: 64 })
  src.data.copy(out.data)
  const pixel = (png: PNG, x: number, y: number) => (y * 64 + x) * 4

  for (const corner of ARM_CORNERS) {
    // Clear the arm area, then draw each face in its new place.
    for (let y = corner.y; y < corner.y + 16; y++) {
      for (let x = corner.x; x < corner.x + 16; x++) out.data.fill(0, pixel(out, x, y), pixel(out, x, y) + 4)
    }
    from.forEach((f, i) => {
      const t = to[i]
      for (let y = 0; y < t.h; y++) {
        for (let x = 0; x < t.w; x++) {
          const sx = mapColumn(x, f.w, t.w)
          const s = pixel(src, corner.x + f.x + sx, corner.y + f.y + y)
          const d = pixel(out, corner.x + t.x + x, corner.y + t.y + y)
          src.data.copy(out.data, d, s, s + 4)
        }
      }
    })
  }
  return out
}

function mapColumn (x: number, fromWidth: number, toWidth: number): number {
  if (fromWidth === toWidth) return x
  if (fromWidth === 3 && toWidth === 4) return [0, 1, 1, 2][x] // widen
  return [0, 1, 3][x] // narrow 4 -> 3
}

function build (): void {
  const skin = readSkin(path.join(sourceDir, 'skin.png'))
  const slim = isSlim(skin)
  const slimSkin = slim ? skin : convertArms(skin, WIDE_FACES, SLIM_FACES)
  const wideSkin = slim ? convertArms(skin, SLIM_FACES, WIDE_FACES) : skin

  fs.rmSync(buildDir, { recursive: true, force: true })
  const textures = path.join(buildDir, 'assets', 'minecraft', 'textures', 'entity', 'player')
  fs.mkdirSync(path.join(textures, 'slim'), { recursive: true })
  fs.mkdirSync(path.join(textures, 'wide'), { recursive: true })
  fs.writeFileSync(path.join(textures, 'slim', 'alex.png'), PNG.sync.write(slimSkin))
  fs.writeFileSync(path.join(textures, 'wide', 'alex.png'), PNG.sync.write(wideSkin))
  fs.copyFileSync(path.join(sourceDir, 'pack.mcmeta'), path.join(buildDir, 'pack.mcmeta'))
  fs.writeFileSync(path.join(buildDir, MARKER), 'Installed by skybot/scripts/skin.ts\n')

  console.log(`Built the pack from a ${slim ? 'slim' : 'classic'}-arm skin.`)
}

function install (): void {
  build()
  if (!fs.existsSync(minecraftDir)) {
    throw new Error(`Minecraft folder not found at ${minecraftDir}. Set MINECRAFT_DIR to your launcher's game folder.`)
  }
  removeInstalled()
  fs.cpSync(buildDir, installDir, { recursive: true })
  console.log(`Installed to ${installDir}.`)
  console.log('In Minecraft: Options > Resource Packs, move "skybot-skin" to the right, then Done.')
}

function removeInstalled (): boolean {
  if (!fs.existsSync(installDir)) return false
  // Only remove a folder this script made.
  if (!fs.existsSync(path.join(installDir, MARKER))) {
    throw new Error(`${installDir} exists but wasn't installed by this script, so I'm leaving it alone.`)
  }
  fs.rmSync(installDir, { recursive: true })
  return true
}

function uninstall (): void {
  console.log(removeInstalled() ? `Removed ${installDir}. Bots look like Alex again.` : 'The skin pack isn\'t installed.')
}

const command = process.argv[2]
try {
  if (command === 'install') install()
  else if (command === 'uninstall') uninstall()
  else if (command === 'build') build()
  else {
    console.log('Usage: npm run skin install | uninstall | build')
    process.exitCode = 1
  }
} catch (err) {
  console.error((err as Error).message)
  process.exitCode = 1
}
