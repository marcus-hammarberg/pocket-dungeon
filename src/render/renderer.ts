import { Application, Container, Graphics, Text } from 'pixi.js'
import type { Vec, World } from '../sim/types'
import { isLit } from '../sim/world'

const TILE = 32
/** How many tiles fit across the shorter side of the screen. */
const VIEW_TILES = 15
// ponytail: coloured shapes and a hard-edged torch. Sprites and a soft light falloff come in milestone 5.
const COLOR = {
  floor: 0x2a2a33,
  floorSeen: 0x141418,
  wall: 0x4a4a58,
  wallSeen: 0x24242b,
  hero: 0x4fa3ff,
  monster: 0xd9534f,
  hpBack: 0x000000,
  hpFill: 0x5cb85c,
}

export function createRenderer(app: Application, seed: number) {
  const scene = new Container()
  const map = new Graphics()
  const units = new Graphics()
  scene.addChild(map, units)
  const hud = new Text({ text: '', style: { fill: 0xffffff, fontSize: 18, fontFamily: 'sans-serif' } })
  hud.position.set(12, 12)
  app.stage.addChild(scene, hud)

  /** Centres the camera on the hero without showing past the map's edge. Runs every frame, so resizes just work. */
  function placeCamera(w: World): void {
    const scale = Math.min(app.screen.width, app.screen.height) / (VIEW_TILES * TILE)
    scene.scale.set(scale)
    const offset = (screenPx: number, mapTiles: number, heroTiles: number) => {
      const mapPx = mapTiles * TILE * scale
      if (mapPx <= screenPx) return (screenPx - mapPx) / 2
      return -Math.min(Math.max(heroTiles * TILE * scale - screenPx / 2, 0), mapPx - screenPx)
    }
    scene.position.set(
      offset(app.screen.width, w.room.width, w.hero.pos.x),
      offset(app.screen.height, w.room.height, w.hero.pos.y),
    )
  }

  /** Explored tiles on screen only: lit ones bright, remembered ones dim. Never-seen tiles stay black. */
  function drawMap(w: World): void {
    map.clear()
    const { room, explored } = w
    const topLeft = toWorld({ x: 0, y: 0 })
    const bottomRight = toWorld({ x: app.screen.width, y: app.screen.height })
    const x0 = Math.max(0, Math.floor(topLeft.x))
    const x1 = Math.min(room.width - 1, Math.floor(bottomRight.x))
    const y0 = Math.max(0, Math.floor(topLeft.y))
    const y1 = Math.min(room.height - 1, Math.floor(bottomRight.y))
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const i = y * room.width + x
        if (!explored[i]) continue
        const lit = isLit(w, { x: x + 0.5, y: y + 0.5 })
        const color = room.walls[i] ? (lit ? COLOR.wall : COLOR.wallSeen) : lit ? COLOR.floor : COLOR.floorSeen
        map.rect(x * TILE, y * TILE, TILE, TILE).fill(color)
      }
    }
  }

  function drawUnits(w: World): void {
    units.clear()
    for (const u of [w.hero, ...w.monsters.filter((m) => isLit(w, m.pos))]) {
      const cx = u.pos.x * TILE
      const cy = u.pos.y * TILE
      units.circle(cx, cy, u.stats.radius * TILE).fill(u === w.hero ? COLOR.hero : COLOR.monster)
      const barW = TILE * 0.8
      const barY = cy - u.stats.radius * TILE - 8
      units.rect(cx - barW / 2, barY, barW, 4).fill(COLOR.hpBack)
      units.rect(cx - barW / 2, barY, (barW * Math.max(0, u.hp)) / u.stats.maxHp, 4).fill(COLOR.hpFill)
    }
  }

  function draw(w: World): void {
    placeCamera(w)
    drawMap(w)
    drawUnits(w)
    hud.text =
      w.status === 'dead'
        ? `You died. Reload to retry seed ${seed}.`
        : w.monsters.length === 0
          ? `Dungeon cleared! Seed ${seed}`
          : `Seed ${seed} · HP ${Math.ceil(w.hero.hp)} / ${w.hero.stats.maxHp}`
  }

  function toWorld(screen: Vec): Vec {
    return { x: (screen.x - scene.x) / scene.scale.x / TILE, y: (screen.y - scene.y) / scene.scale.y / TILE }
  }

  return { draw, toWorld }
}
