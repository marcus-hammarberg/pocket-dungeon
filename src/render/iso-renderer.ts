import { Application, Container, Graphics, Sprite, Text } from 'pixi.js'
import type { Unit, Vec, World } from '../sim/types'
import { isLit, keysHeld, keysTotal, maxHp } from '../sim/world'
import type { Art, SpriteArt, SpriteId } from './assets'
import { HP_BAR, RARITY_COLOR, SHADOW_ALPHA, TILE_H, TILE_W } from './config'
import { armourText, hudText, weaponText } from './hud'
import { RANK, cameraScale, depthKey, gridToScreen, screenToGrid } from './iso'
import decor from '../content/decor.json'
import { TURN_DIR, pickPieces } from './tiles'

/** Explored but not lit: the remembered map. */
const FOG_TINT = 0x4a4a5a
/** The exit stairs while keys are missing. */
const LOCKED_TINT = 0x9a9a9a
/** A key the hero doesn't hold yet, in the HUD row. */
const MISSING_KEY = { tint: 0x333333, alpha: 0.5 }
/** HUD weapon icon height in screen pixels, left of the weapon line. */
const WEAPON_ICON_PX = 22
/** HUD key icon height in screen pixels. */
const KEY_ICON_PX = 40

/** One creature on screen: shadow, sprite and HP bar, positioned at its feet. */
interface CreatureView {
  root: Container
  body: Sprite
  hp: Graphics
  art: SpriteArt
  /** Last screen x, to flip the sprite toward where it walks. */
  lastX: number
}

/**
 * Isometric view of the same World. Floors sit in their own layer; everything that stands up
 * goes in one layer sorted back to front (painter's algorithm).
 */
export function createIsoRenderer(app: Application, seed: number, art: Art, w: World) {
  const scene = new Container()
  const floors = new Container()
  /** Flat things on the floor (items): above floors, under everything standing. */
  const flat = new Graphics()
  /** Item sprites lying on the floor, over their rarity glow in `flat`; reused frame to frame. */
  const floorItems = new Container()
  const standing = new Container({ sortableChildren: true })
  scene.addChild(floors, flat, floorItems, standing)
  /** Status, weapon and armour lines, top-left; the last two tinted by rarity. */
  const [hud, weaponHud, armourHud] = [0, 1, 2].map((row) => {
    const line = new Text({ text: '', style: { fill: 0xffffff, fontSize: 18, fontFamily: 'sans-serif' } })
    line.position.set(12, 12 + row * 24)
    return line
  })
  /** The wielded weapon's sprite, left of its line; hidden with bare hands. The weapon text starts after it. */
  const weaponIcon = new Sprite()
  weaponIcon.position.set(12, 12 + 24 - 1)
  weaponHud.x = 12 + WEAPON_ICON_PX + 6
  /** One icon per key, under the text lines: a different key each, dimmed until held. */
  const keyIcons = Array.from({ length: keysTotal(w) }, (_, i) => {
    const icon = new Sprite(art.sprites[`key${(i % 3) + 1}` as SpriteId].texture)
    icon.scale.set(KEY_ICON_PX / icon.texture.height)
    icon.position.set(12 + i * (icon.width + 6), 12 + 3 * 24)
    return icon
  })
  app.stage.addChild(scene, hud, weaponHud, weaponIcon, armourHud, ...keyIcons)

  const { room } = w
  /** The static map, built once per run: every piece with the cell index it takes its fog from. */
  const map: { i: number; sprite: Sprite }[] = []
  let exitSprite: Sprite | undefined
  /** Chest sprites by chest id (its index in World.chests), to swap in the open texture. */
  const chestSprites: Sprite[] = []
  for (const piece of pickPieces(room, seed, decor)) {
    const tile = art.tiles[piece.id]
    const sprite = place(new Sprite(tile.textures[piece.dir]), tile.anchor, { x: piece.x + 0.5, y: piece.y + 0.5 })
    sprite.scale.y = tile.scaleY
    if (piece.flat) floors.addChild(sprite)
    else {
      sprite.zIndex = depthKey(piece.depth, piece.id === 'exit' ? RANK.exit : RANK.wall)
      standing.addChild(sprite)
    }
    if (piece.id === 'exit') exitSprite = sprite
    if (piece.id === 'chestClosed') chestSprites[w.chests.findIndex((c) => c.x === piece.x && c.y === piece.y)] = sprite
    map.push({ i: piece.y * room.width + piece.x, sprite })
  }

  if (new URL(location.href).searchParams.get('debug') === 'grid') scene.addChild(debugGrid(w))

  function place(s: Sprite, anchor: [number, number], at: Vec): Sprite {
    s.anchor.set(anchor[0], anchor[1])
    const p = gridToScreen(at)
    s.position.set(p.x, p.y)
    return s
  }

  /** Centres the hero. Zoom: see cameraScale. */
  function placeCamera(w: World): void {
    const scale = cameraScale(app.screen.width, app.screen.height)
    scene.scale.set(scale)
    const hero = gridToScreen(w.hero.pos)
    scene.position.set(app.screen.width / 2 - hero.x * scale, app.screen.height / 2 - hero.y * scale)
  }

  /** Explored pieces only: lit ones in full colour, remembered ones dim. Never-seen cells stay black. */
  // ponytail: touches every piece each frame (~6k property sets); cull to the screen if profiling says so.
  function drawMap(w: World): void {
    w.chests.forEach((c, id) => {
      chestSprites[id].texture = art.tiles[c.open ? 'chestOpen' : 'chestClosed'].textures[TURN_DIR[c.facing]]
    })
    for (const { i, sprite } of map) {
      sprite.visible = w.explored[i]
      if (!sprite.visible) continue
      const lit = isLit(w, { x: (i % room.width) + 0.5, y: Math.floor(i / room.width) + 0.5 })
      sprite.tint = !lit ? FOG_TINT : sprite === exitSprite && keysHeld(w) < keysTotal(w) ? LOCKED_TINT : 0xffffff
    }
  }

  /**
   * A weapon is its sprite (`assets.json`, by base id) on a glow in its rarity's colour. Armour has no art yet: an
   * oval in that colour. Shown once explored.
   * A key never lies on the floor in play: a chest's key is taken the tick it comes out.
   */
  function drawFloor(w: World): void {
    flat.clear()
    let used = 0
    for (const it of w.items) {
      if (!w.explored[Math.floor(it.y) * room.width + Math.floor(it.x)]) continue
      const lit = isLit(w, it)
      const color = RARITY_COLOR[it.item.rarity][lit ? 'lit' : 'seen']
      const itemArt = sprites[it.item.spec.base as SpriteId] as SpriteArt | undefined
      if (itemArt) {
        const c = gridToScreen(it)
        flat.ellipse(c.x, c.y, TILE_W * 0.22, TILE_H * 0.22).fill({ color, alpha: 0.5 })
        const s = (floorItems.children[used++] as Sprite | undefined) ?? floorItems.addChild(new Sprite())
        s.texture = itemArt.texture
        place(s, itemArt.anchor, it)
        s.scale.set((itemArt.height * TILE_W) / itemArt.texture.height)
        s.tint = lit ? 0xffffff : FOG_TINT
        s.visible = true
        continue
      }
      const c = gridToScreen(it)
      flat.ellipse(c.x, c.y, TILE_W * 0.16, TILE_H * 0.16).fill(color)
    }
    for (let i = used; i < floorItems.children.length; i++) floorItems.children[i].visible = false
  }

  const creatures = new Map<number, CreatureView>()
  const { sprites } = art

  function creatureView(u: Unit): CreatureView {
    let view = creatures.get(u.id)
    if (view) return view
    const art = sprites[u.kind as SpriteId]
    const root = new Container()
    const rx = u.stats.radius * TILE_W
    const shadow = new Graphics().ellipse(0, 0, rx, (rx * TILE_H) / TILE_W).fill({ color: 0x000000, alpha: SHADOW_ALPHA })
    const body = new Sprite(art.texture)
    body.anchor.set(art.anchor[0], art.anchor[1])
    body.scale.set((art.height * TILE_W) / art.texture.height)
    const hp = new Graphics()
    root.addChild(shadow, body, hp)
    standing.addChild(root)
    view = { root, body, hp, art, lastX: NaN }
    creatures.set(u.id, view)
    return view
  }

  /** The hero always; monsters only while lit. Dead monsters' views are dropped. */
  function drawCreatures(w: World): void {
    const shown = new Set<number>()
    for (const u of [w.hero, ...w.monsters]) {
      if (u !== w.hero && !isLit(w, u.pos)) continue
      shown.add(u.id)
      const v = creatureView(u)
      const p = gridToScreen(u.pos)
      v.root.position.set(p.x, p.y)
      v.root.zIndex = depthKey(u.pos.x + u.pos.y, RANK.creature)
      v.root.visible = true
      // Flip toward the walking direction; standing still keeps the last facing.
      if (Math.abs(p.x - v.lastX) > 0.5) {
        const goingLeft = p.x < v.lastX
        v.body.scale.x = Math.abs(v.body.scale.x) * (goingLeft === (v.art.faces === 'left') ? 1 : -1)
      }
      v.lastX = p.x
      // An anchor below the feet (the bat's) lifts the sprite off its shadow.
      const top = -v.art.anchor[1] * v.art.height * TILE_W
      const barW = HP_BAR.width * TILE_W
      v.hp
        .clear()
        .rect(-barW / 2, top - HP_BAR.gap, barW, HP_BAR.height)
        .fill(0x000000)
        .rect(-barW / 2, top - HP_BAR.gap, (barW * Math.max(0, u.hp)) / maxHp(u), HP_BAR.height)
        .fill(0x5cb85c)
    }
    for (const [id, v] of creatures) {
      if (shown.has(id)) continue
      v.root.visible = false
      if (id !== w.hero.id && !w.monsters.some((m) => m.id === id)) {
        v.root.destroy({ children: true })
        creatures.delete(id)
      }
    }
  }

  function draw(w: World): void {
    placeCamera(w)
    drawMap(w)
    drawFloor(w)
    drawCreatures(w)
    hud.text = hudText(w, seed)
    weaponHud.text = weaponText(w)
    weaponHud.tint = w.hero.weapon ? RARITY_COLOR[w.hero.weapon.rarity].lit : 0xffffff
    const wielded = w.hero.weapon && sprites[w.hero.weapon.spec.base as SpriteId]
    weaponIcon.visible = !!wielded
    if (wielded) {
      weaponIcon.texture = wielded.texture
      weaponIcon.scale.set(WEAPON_ICON_PX / wielded.texture.height)
    }
    armourHud.text = armourText(w)
    armourHud.tint = w.hero.armour ? RARITY_COLOR[w.hero.armour.rarity].lit : 0xffffff
    keyIcons.forEach((icon, i) => {
      const held = i < keysHeld(w)
      icon.tint = held ? 0xffffff : MISSING_KEY.tint
      icon.alpha = held ? 1 : MISSING_KEY.alpha
    })
  }

  function toWorld(screen: Vec): Vec {
    return screenToGrid(scene.toLocal(screen))
  }

  /**
   * The visible monster whose sprite is under the pointer, front-most first. A monster's body is
   * drawn above its feet, so clicking its head would otherwise hit the floor behind it.
   */
  function monsterAt(screen: Vec, w: World): number | undefined {
    let best: { id: number; z: number } | undefined
    for (const [id, v] of creatures) {
      if (id === w.hero.id || !v.root.visible || !v.body.getBounds().containsPoint(screen.x, screen.y)) continue
      if (!best || v.root.zIndex > best.z) best = { id, z: v.root.zIndex }
    }
    return best?.id
  }

  /**
   * The closed chest under the pointer, front-most first: its tile, or its body drawn above the tile centre (a finger
   * lands on the lid). Open chests are no target.
   */
  // ponytail: a box around the art (measured from chestClosed: about ±0.3 tile wide, 40 px above the centre),
  // not per-pixel alpha; tighten if it steals clicks from the floor behind.
  function chestAt(screen: Vec, w: World): number | undefined {
    const local = scene.toLocal(screen)
    const g = screenToGrid(local)
    let best: { id: number; depth: number } | undefined
    w.chests.forEach((c, id) => {
      if (c.open || !w.explored[c.y * room.width + c.x]) return
      const centre = gridToScreen({ x: c.x + 0.5, y: c.y + 0.5 })
      const onTile = Math.floor(g.x) === c.x && Math.floor(g.y) === c.y
      const onBody =
        Math.abs(local.x - centre.x) < TILE_W * 0.3 && local.y > centre.y - TILE_H * 0.6 && local.y < centre.y + TILE_H / 2
      if ((onTile || onBody) && (!best || c.x + c.y > best.depth)) best = { id, depth: c.x + c.y }
    })
    return best?.id
  }

  return { draw, toWorld, monsterAt, chestAt }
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
