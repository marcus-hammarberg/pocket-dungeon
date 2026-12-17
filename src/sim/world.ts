import { distance, followPath, nudge } from './movement'
import { findPath } from './path'
import { dps, makeItem, type ItemContent } from './item'
import type { Command, FloorItem, Item, Room, Unit, UnitStats, Vec, WeaponItem, World } from './types'

export const TICKS_PER_SECOND = 60
const TICK_DT = 1 / TICKS_PER_SECOND
/** Extra tiles around a monster that still count as clicking it (fingers are fat). */
const CLICK_SLOP = 0.2
/** A chasing unit plans its path again this often, because its target keeps moving. */
const REPATH_TICKS = 15
/** A monster gives up if the walk to the hero is longer than this many times its aggro range. */
const CHASE_LIMIT = 2
/** Slots in the hero's bag. */
export const BAG_SIZE = 8
/** Armour never takes more than this percent off a hit, so the hero always takes real damage. */
export const ARMOUR_CAP = 60

/** `monsterStats` maps each monster kind in the room to its stats (units.json `monsters`); `items` is items.json, to build what lies on the floor and drops. */
export function createWorld(
  room: Room,
  heroStats: UnitStats,
  monsterStats: Record<string, UnitStats>,
  items: ItemContent = { weapons: {} },
): World {
  let nextId = 1
  const spawn = (pos: Vec, kind: string, stats: UnitStats | undefined, drop?: Item): Unit => {
    if (!stats) throw new Error(`No stats for monster kind '${kind}'`)
    return {
      id: nextId++,
      kind,
      pos: { x: pos.x, y: pos.y }, // not a spread: a spawn carries its kind too
      hp: stats.maxHp,
      stats,
      cooldown: 0,
      order: { type: 'idle' },
      path: [],
      repathIn: 0,
      weapon: null,
      armour: null,
      bag: kind === 'hero' ? Array<Item | null>(BAG_SIZE).fill(null) : [],
      ...(drop && { drop }),
    }
  }
  const world: World = {
    tick: 0,
    room,
    hero: spawn(room.heroSpawn, 'hero', heroStats),
    monsters: room.monsterSpawns.map((p) => spawn(p, p.kind, monsterStats[p.kind], p.drop && makeItem(p.drop, items))),
    explored: room.walls.map(() => false),
    keys: room.keys.map((k) => ({ ...k })),
    items: room.items.map((i) => ({ x: i.x, y: i.y, item: makeItem(i.item, items) })),
    status: 'playing',
  }
  markExplored(world)
  return world
}

/** Base max HP plus what the worn armour adds. */
export function maxHp(unit: Unit): number {
  return unit.stats.maxHp + (unit.armour?.maxHp ?? 0)
}

/** Something lies under the hero that they would pick up, but the bag is full: the HUD says so. */
export function bagFullHere(world: World): boolean {
  const { hero } = world
  return hero.bag.every(Boolean) && world.items.some((i) => !i.wait && sameTile(i, hero.pos))
}

function sameTile(a: Vec, b: Vec): boolean {
  return Math.floor(a.x) === Math.floor(b.x) && Math.floor(a.y) === Math.floor(b.y)
}

export function keysHeld(world: World): number {
  return world.room.keys.length - world.keys.length
}

/** The hero stands on the exit tile, whether or not it is open. */
export function atExit(world: World): boolean {
  return world.room.exit !== null && sameTile(world.hero.pos, world.room.exit)
}

/** Inside the hero's torch radius. */
export function isLit(world: World, p: Vec): boolean {
  return distance(p, world.hero.pos) <= (world.hero.stats.lightRadius ?? 0)
}

/** The visible monster under a pointer, if any. */
export function unitAt(world: World, p: Vec): Unit | undefined {
  return world.monsters.find((m) => isLit(world, m.pos) && distance(m.pos, p) <= m.stats.radius + CLICK_SLOP)
}

/** Advances the world one fixed tick. The latest command replaces the hero's order. */
export function step(world: World, commands: Command[]): void {
  if (world.status !== 'playing') return
  for (const c of commands) command(world, c)

  actHero(world)
  for (const m of world.monsters) actMonster(world, m)

  for (const m of world.monsters) {
    if (m.hp <= 0 && m.drop) world.items.push({ x: Math.floor(m.pos.x) + 0.5, y: Math.floor(m.pos.y) + 0.5, item: m.drop })
  }
  world.monsters = world.monsters.filter((m) => m.hp > 0)
  separate(world)
  // Death first: a hero who dies on the exit tile has lost.
  if (world.hero.hp <= 0) world.status = 'dead'
  else {
    world.hero.hp = Math.min(maxHp(world.hero), world.hero.hp + (world.hero.stats.regen ?? 0) * TICK_DT)
    world.keys = world.keys.filter((k) => !sameTile(k, world.hero.pos))
    pickUp(world)
    if (world.keys.length === 0 && atExit(world)) world.status = 'won'
  }
  for (const u of [world.hero, ...world.monsters]) {
    u.cooldown = Math.max(0, u.cooldown - 1)
    u.repathIn = Math.max(0, u.repathIn - 1)
  }
  markExplored(world)
  world.tick++
}

/**
 * Applies one player command. `step` applies a tick's commands first; the bag screen calls this directly while the
 * game is paused, which is the same as applying it at the start of the next tick.
 */
export function command(world: World, c: Command): void {
  const hero = world.hero
  if (c.type === 'equip' || c.type === 'drop') {
    const item = Number.isInteger(c.slot) ? hero.bag[c.slot] : undefined
    if (!item) return // an empty or made-up slot: ignore it
    if (c.type === 'drop') {
      hero.bag[c.slot] = null
      world.items.push({ ...tileCentre(hero.pos), item, wait: true })
    } else if (item.kind === 'weapon') {
      hero.bag[c.slot] = hero.weapon
      hero.weapon = item
    } else {
      hero.bag[c.slot] = hero.armour
      hero.armour = item
      hero.hp = Math.min(hero.hp, maxHp(hero))
    }
  } else if (c.type === 'move') {
    const path = findPath(world.room, hero.pos, c.to)
    if (!path) return // a click on a wall or outside the map: ignore it
    hero.order = c
    hero.path = path
  } else {
    hero.order = c
    hero.path = []
    hero.repathIn = 0
  }
}

/** Close the distance along a path, then hit whenever the cooldown allows. */
function engage(attacker: Unit, target: Unit, room: Room, maxPath: number): void {
  if (distance(attacker.pos, target.pos) <= attacker.stats.attackRange) {
    attacker.path = []
    if (attacker.cooldown === 0) {
      const { damage, attackCooldown } = attacker.weapon ?? attacker.stats
      target.hp -= damage * (1 - Math.min(ARMOUR_CAP, target.armour?.armour ?? 0) / 100)
      attacker.cooldown = Math.round(attackCooldown * TICKS_PER_SECOND)
    }
    return
  }
  if (attacker.repathIn === 0 || attacker.path.length === 0) {
    attacker.path = findPath(room, attacker.pos, target.pos, maxPath) ?? []
    attacker.repathIn = REPATH_TICKS
  }
  followPath(attacker, room, TICK_DT)
}

function tileCentre(p: Vec): Vec {
  return { x: Math.floor(p.x) + 0.5, y: Math.floor(p.y) + 0.5 }
}

/**
 * Smart pickup of whatever lies under the hero. A weapon with more damage per second is equipped and the old one
 * bagged; armour is only worn into an empty slot; everything else goes into the bag. With the bag full, things stay
 * on the floor, except that a better weapon is still equipped and the old one dropped. Never loses an item.
 */
function pickUp(world: World): void {
  const hero = world.hero
  for (const i of world.items) if (i.wait && !sameTile(i, hero.pos)) delete i.wait
  const here = world.items.filter((i) => !i.wait && sameTile(i, hero.pos))
  if (here.length === 0) return
  const weapons = here
    .filter((i): i is FloorItem & { item: WeaponItem } => i.item.kind === 'weapon')
    .sort((a, b) => dps(b.item) - dps(a.item))
  const left: FloorItem[] = []
  for (const floor of [...weapons, ...here.filter((i) => i.item.kind === 'armour')]) {
    const { item } = floor
    let spare: Item | null = item
    if (item.kind === 'weapon' && dps(item) > dps(hero.weapon ?? hero.stats)) [spare, hero.weapon] = [hero.weapon, item]
    else if (item.kind === 'armour' && !hero.armour) [spare, hero.armour] = [null, item]
    if (!spare) continue
    const free = hero.bag.indexOf(null)
    if (free >= 0) hero.bag[free] = spare
    else left.push(spare === item ? floor : { ...tileCentre(hero.pos), item: spare })
  }
  world.items = [...world.items.filter((i) => !here.includes(i)), ...left]
}

function actHero(world: World): void {
  const hero = world.hero
  const order = hero.order
  if (order.type === 'move') {
    if (followPath(hero, world.room, TICK_DT)) hero.order = { type: 'idle' }
  } else if (order.type === 'attack') {
    const target = world.monsters.find((m) => m.id === order.targetId && m.hp > 0)
    if (target) engage(hero, target, world.room, Infinity)
    else hero.order = { type: 'idle' }
  }
}

function actMonster(world: World, monster: Unit): void {
  if (monster.hp <= 0) return
  const aggro = monster.stats.aggroRange ?? 0
  if (distance(monster.pos, world.hero.pos) <= aggro) engage(monster, world.hero, world.room, aggro * CHASE_LIMIT)
}

/**
 * Pushes overlapping units apart so a swarm forms a ring instead of one stack.
 * Two monsters share the push; a monster touching the hero takes all of it, so the hero is never shoved.
 * ponytail: O(n²) over all units, fine for ~50. Use a spatial grid if counts reach the hundreds.
 */
function separate(world: World): void {
  const all = [world.hero, ...world.monsters]
  for (let i = 0; i < all.length; i++) {
    for (let j = i + 1; j < all.length; j++) {
      const a = all[i]
      const b = all[j]
      const d = distance(a.pos, b.pos)
      const overlap = a.stats.radius + b.stats.radius - d
      if (overlap <= 0) continue
      // Exactly on top of each other: push along x so the result stays deterministic.
      const nx = d > 0 ? (b.pos.x - a.pos.x) / d : 1
      const ny = d > 0 ? (b.pos.y - a.pos.y) / d : 0
      const aShare = a === world.hero ? 0 : overlap / 2
      const bShare = a === world.hero ? overlap : overlap / 2
      nudge(a, -nx * aShare, -ny * aShare, world.room)
      nudge(b, nx * bShare, ny * bShare, world.room)
    }
  }
}

/** Marks every tile whose centre is inside the torch radius as explored. */
function markExplored(world: World): void {
  const { room, hero } = world
  const r = hero.stats.lightRadius ?? 0
  for (let y = Math.max(0, Math.floor(hero.pos.y - r)); y <= Math.min(room.height - 1, hero.pos.y + r); y++) {
    for (let x = Math.max(0, Math.floor(hero.pos.x - r)); x <= Math.min(room.width - 1, hero.pos.x + r); x++) {
      if (isLit(world, { x: x + 0.5, y: y + 0.5 })) world.explored[y * room.width + x] = true
    }
  }
}
