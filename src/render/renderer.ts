import { Application, Container, Graphics, Text } from 'pixi.js'
import type { Vec, World } from '../sim/types'

const TILE = 32
// ponytail: coloured shapes instead of sprites. The asset manifest arrives with the first real sprite.
const COLOR = { wall: 0x3a3a46, floor: 0x1e1e24, hero: 0x4fa3ff, monster: 0xd9534f, hpBack: 0x000000, hpFill: 0x5cb85c }

export function createRenderer(app: Application, world: World) {
  const { room } = world
  const scene = new Container()
  const tiles = new Graphics()
  for (let y = 0; y < room.height; y++) {
    for (let x = 0; x < room.width; x++) {
      tiles.rect(x * TILE, y * TILE, TILE, TILE).fill(room.walls[y * room.width + x] ? COLOR.wall : COLOR.floor)
    }
  }
  const units = new Graphics()
  scene.addChild(tiles, units)
  const hud = new Text({ text: '', style: { fill: 0xffffff, fontSize: 18, fontFamily: 'sans-serif' } })
  hud.position.set(12, 12)
  app.stage.addChild(scene, hud)

  /** Scale the room to fit the window and centre it. Runs every frame so resizes just work. */
  function fit(): void {
    const scale = Math.min(app.screen.width / (room.width * TILE), app.screen.height / (room.height * TILE))
    scene.scale.set(scale)
    scene.position.set((app.screen.width - room.width * TILE * scale) / 2, (app.screen.height - room.height * TILE * scale) / 2)
  }

  function draw(w: World): void {
    fit()
    units.clear()
    for (const u of [w.hero, ...w.monsters]) {
      const cx = u.pos.x * TILE
      const cy = u.pos.y * TILE
      units.circle(cx, cy, u.stats.radius * TILE).fill(u === w.hero ? COLOR.hero : COLOR.monster)
      const barW = TILE * 0.8
      const barY = cy - u.stats.radius * TILE - 8
      units.rect(cx - barW / 2, barY, barW, 4).fill(COLOR.hpBack)
      units.rect(cx - barW / 2, barY, (barW * Math.max(0, u.hp)) / u.stats.maxHp, 4).fill(COLOR.hpFill)
    }
    hud.text =
      w.status === 'dead'
        ? 'You died. Reload to try again.'
        : w.monsters.length === 0
          ? 'Monster slain! Reload to play again.'
          : `HP ${w.hero.hp} / ${w.hero.stats.maxHp}`
  }

  function toWorld(screen: Vec): Vec {
    return { x: (screen.x - scene.x) / scene.scale.x / TILE, y: (screen.y - scene.y) / scene.scale.y / TILE }
  }

  return { draw, toWorld }
}
