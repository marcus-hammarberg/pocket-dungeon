import { Application, Container, Graphics, Sprite, Text } from 'pixi.js'
import type { Vec, World } from '../sim/types'
import { isLit } from '../sim/world'
import type { Art } from './assets'
import { TILE_W, VIEW_TILES } from './config'
import { hudText } from './hud'
import { gridToScreen, screenToGrid } from './iso'

/** Explored but not lit: the remembered map. */
const FOG_TINT = 0x4a4a5a

/**
 * Isometric view of the same World. Floors sit in their own layer; everything that stands up
 * goes in one layer sorted back to front (painter's algorithm).
 */
export function createIsoRenderer(app: Application, seed: number, art: Art, w: World) {
  const scene = new Container()
  const floors = new Container()
  const standing = new Container({ sortableChildren: true })
  scene.addChild(floors, standing)
  const hud = new Text({ text: '', style: { fill: 0xffffff, fontSize: 18, fontFamily: 'sans-serif' } })
  hud.position.set(12, 12)
  app.stage.addChild(scene, hud)

  const { room } = w
  /** Row-major like room.walls: the floor sprite of each floor cell. */
  const floorAt: (Sprite | undefined)[] = []
  for (let y = 0; y < room.height; y++) {
    for (let x = 0; x < room.width; x++) {
      if (room.walls[y * room.width + x]) continue
      const s = place(new Sprite(art.tiles.floor.textures.N), art.tiles.floor.anchor, { x: x + 0.5, y: y + 0.5 })
      floors.addChild(s)
      floorAt[y * room.width + x] = s
    }
  }

  if (new URL(location.href).searchParams.get('debug') === 'grid') scene.addChild(debugGrid(w))

  function place(s: Sprite, anchor: [number, number], at: Vec): Sprite {
    s.anchor.set(anchor[0], anchor[1])
    const p = gridToScreen(at)
    s.position.set(p.x, p.y)
    return s
  }

  /** Centres the hero. Zoom fits VIEW_TILES tile widths across the shorter side of the screen. */
  function placeCamera(w: World): void {
    const scale = Math.min(app.screen.width, app.screen.height) / (VIEW_TILES * TILE_W)
    scene.scale.set(scale)
    const hero = gridToScreen(w.hero.pos)
    scene.position.set(app.screen.width / 2 - hero.x * scale, app.screen.height / 2 - hero.y * scale)
  }

  // ponytail: updates every cell each frame (~5k property sets); cull to the screen if profiling says so.
  function drawMap(w: World): void {
    for (let i = 0; i < floorAt.length; i++) {
      const s = floorAt[i]
      if (!s) continue
      s.visible = w.explored[i]
      if (s.visible) s.tint = isLit(w, { x: (i % room.width) + 0.5, y: Math.floor(i / room.width) + 0.5 }) ? 0xffffff : FOG_TINT
    }
  }

  function draw(w: World): void {
    placeCamera(w)
    drawMap(w)
    hud.text = hudText(w, seed)
  }

  function toWorld(screen: Vec): Vec {
    return screenToGrid(scene.toLocal(screen))
  }

  return { draw, toWorld }
}

/** `?debug=grid`: every cell's diamond outline, walls in red, to check anchors and wall rotations by eye. */
function debugGrid(w: World): Graphics {
  const g = new Graphics()
  for (let y = 0; y < w.room.height; y++) {
    for (let x = 0; x < w.room.width; x++) {
      const pts = [
        { x, y },
        { x: x + 1, y },
        { x: x + 1, y: y + 1 },
        { x, y: y + 1 },
      ].flatMap((p) => {
        const s = gridToScreen(p)
        return [s.x, s.y]
      })
      g.poly(pts).stroke({ width: 2, color: w.room.walls[y * w.room.width + x] ? 0xff4040 : 0x40ff40, alpha: 0.5 })
    }
  }
  return g
}
