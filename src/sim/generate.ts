import { createRng, type Rng } from './rng'
import { chestFacing, isWall, STEPS } from './room'
import type { Prop, Room, RoomChest, Vec } from './types'

/** Keys per dungeon, each in a chest. Winning means holding all of them. */
const KEY_COUNT = 3
/** Loot chests get their own random stream, so adding them changed no existing seed's map, monsters or drops. */
const CHEST_SALT = 0xc4e57

export interface Range {
  min: number
  max: number
}

export interface DungeonOptions {
  width: number
  height: number
  maxRooms: number
  roomSize: Range
  monstersPerRoom: Range
  /** Monster kind → how often it spawns, relative to the others. */
  monsters: Record<string, number>
  props: PropOptions
  /** Loot chests per dungeon, besides the key chests. */
  chests: { loot: Range }
}

export interface PropOptions {
  /** Per room big enough for it: a table with chairs on some of its sides. */
  tables: { chance: number; kinds: string[]; chairs: Range }
  /** Runs of barrels along a room's walls. */
  barrels: { groupsPerRoom: Range; size: Range; kinds: string[] }
}

/** A rectangle of floor tiles; x, y is its top-left tile. */
export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

/** True if the rects overlap or touch: rooms keep at least one wall tile between them. */
function tooClose(a: Rect, b: Rect): boolean {
  return a.x - 1 < b.x + b.w && b.x - 1 < a.x + a.w && a.y - 1 < b.y + b.h && b.y - 1 < a.y + a.h
}

function centre(r: Rect): Vec {
  return { x: r.x + Math.floor(r.w / 2), y: r.y + Math.floor(r.h / 2) }
}

/**
 * Index of the room whose centre is the longest 4-way walk from `from`.
 * Walking distance, not straight-line: a room just behind a wall can be far away.
 */
export function farthestRoom(room: Room, rooms: Rect[], from: Vec): number {
  const dist = new Array<number>(room.width * room.height).fill(-1)
  const start = Math.floor(from.y) * room.width + Math.floor(from.x)
  dist[start] = 0
  const queue = [start]
  for (let q = 0; q < queue.length; q++) {
    const i = queue[q]
    const x = i % room.width
    const y = (i - x) / room.width
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (isWall(room, x + dx, y + dy)) continue
      const n = (y + dy) * room.width + (x + dx)
      if (dist[n] !== -1) continue
      dist[n] = dist[i] + 1
      queue.push(n)
    }
  }
  const distTo = (r: Rect) => {
    const c = centre(r)
    return dist[c.y * room.width + c.x]
  }
  let best = 0
  rooms.forEach((r, i) => {
    if (distTo(r) > distTo(rooms[best])) best = i
  })
  return best
}

/**
 * Rooms and corridors: place random non-overlapping rooms, then join each room to the
 * previous one with an L-shaped corridor, so every room is reachable by construction.
 * The hero starts in the first room; monsters spawn in the others.
 * The exit is in the room farthest to walk; the keys are in chests in three other rooms, plus a few loot chests.
 */
export function generateDungeon(seed: number, o: DungeonOptions): { room: Room; rooms: Rect[] } {
  if (o.roomSize.min < 1 || o.roomSize.max > Math.min(o.width, o.height) - 2) {
    throw new Error(`roomSize ${o.roomSize.min}-${o.roomSize.max} does not fit a ${o.width}x${o.height} map`)
  }
  const rng = createRng(seed)
  const walls = new Array<boolean>(o.width * o.height).fill(true)
  const dig = (x: number, y: number) => {
    walls[y * o.width + x] = false
  }

  const rooms: Rect[] = []
  for (let attempt = 0; attempt < o.maxRooms * 10 && rooms.length < o.maxRooms; attempt++) {
    const w = rng.int(o.roomSize.min, o.roomSize.max)
    const h = rng.int(o.roomSize.min, o.roomSize.max)
    const r = { x: rng.int(1, o.width - w - 1), y: rng.int(1, o.height - h - 1), w, h }
    if (!rooms.some((other) => tooClose(r, other))) rooms.push(r)
  }
  // The start room, the exit room and one room per key.
  const minRooms = KEY_COUNT + 2
  if (rooms.length < minRooms) {
    throw new Error(`Only ${rooms.length} room(s) fit, need ${minRooms}; make the map bigger or rooms smaller`)
  }

  for (const r of rooms) {
    for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) dig(x, y)
  }

  const digLine = (a: Vec, b: Vec) => {
    for (let y = Math.min(a.y, b.y); y <= Math.max(a.y, b.y); y++) {
      for (let x = Math.min(a.x, b.x); x <= Math.max(a.x, b.x); x++) dig(x, y)
    }
  }
  for (let i = 1; i < rooms.length; i++) {
    const a = centre(rooms[i - 1])
    const b = centre(rooms[i])
    const corner = rng.next() < 0.5 ? { x: b.x, y: a.y } : { x: a.x, y: b.y }
    digLine(a, corner)
    digLine(corner, b)
  }

  const spawnPoints: Vec[] = []
  for (const r of rooms.slice(1)) {
    const count = Math.min(rng.int(o.monstersPerRoom.min, o.monstersPerRoom.max), r.w * r.h)
    const used = new Set<number>()
    while (used.size < count) {
      const x = rng.int(r.x, r.x + r.w - 1)
      const y = rng.int(r.y, r.y + r.h - 1)
      if (used.has(y * o.width + x)) continue
      used.add(y * o.width + x)
      spawnPoints.push({ x: x + 0.5, y: y + 0.5 })
    }
  }

  const start = centre(rooms[0])
  const room: Room = {
    width: o.width,
    height: o.height,
    walls,
    heroSpawn: { x: start.x + 0.5, y: start.y + 0.5 },
    monsterSpawns: [],
    keys: [],
    chests: [],
    exit: null,
    props: [],
    items: [],
  }

  // Placed after the monsters, so adding the goal didn't change any existing seed's map.
  const exitIndex = farthestRoom(room, rooms, room.heroSpawn)
  const exit = centre(rooms[exitIndex])
  room.exit = { x: exit.x + 0.5, y: exit.y + 0.5 }
  // Chests stand against a wall, never on a spawn or the exit, and keep their front tile clear.
  const tile = (p: Vec) => Math.floor(p.y) * o.width + Math.floor(p.x)
  const reserved = new Set([room.heroSpawn, ...spawnPoints, room.exit].map(tile))
  const keyRooms = rooms.map((_, i) => i).filter((i) => i !== 0 && i !== exitIndex)
  for (let k = 0; k < KEY_COUNT; k++) {
    const r = rooms[keyRooms.splice(rng.int(0, keyRooms.length - 1), 1)[0]]
    // The spot where the floor key used to lie (same draws, so every seed kept its map): the chest goes to the wall spot nearest it.
    const was = { x: rng.int(r.x, r.x + r.w - 1), y: rng.int(r.y, r.y + r.h - 1) }
    const spots = wallSpots(room, r, reserved).sort((a, b) => Math.hypot(a.x - was.x, a.y - was.y) - Math.hypot(b.x - was.x, b.y - was.y))
    if (!placeChest(room, spots, 'key', reserved)) throw new Error(`No wall spot for a key chest in the room at ${r.x},${r.y}`)
  }
  const chestRng = createRng(seed ^ CHEST_SALT)
  for (let n = chestRng.int(o.chests.loot.min, o.chests.loot.max); n > 0; n--) {
    const spots = wallSpots(room, rooms[chestRng.int(1, rooms.length - 1)], reserved)
    if (spots.length === 0) continue // no free wall spot: skip this chest
    const from = chestRng.int(0, spots.length - 1)
    placeChest(room, [...spots.slice(from), ...spots.slice(0, from)], undefined, reserved)
  }

  // Last, so adding props didn't change any existing seed's map, spawns or goal.
  furnish(room, rooms, rng, o.props, reserved)
  // Kinds last too: monster types came after props.
  room.monsterSpawns = spawnPoints.map((p) => ({ ...p, kind: weighted(rng, o.monsters) }))
  return { room, rooms }
}

/** A key of `weights`, picked with chance proportional to its value. */
export function weighted(rng: Rng, weights: Record<string, number>): string {
  const entries = Object.entries(weights)
  let r = rng.next() * entries.reduce((sum, [, w]) => sum + w, 0)
  for (const [key, w] of entries) {
    r -= w
    if (r < 0) return key
  }
  return entries[entries.length - 1][0]
}

/** Tiles of `r` where a chest could stand: against a wall with one way to face, off reserved tiles, front not reserved for another chest. */
function wallSpots(room: Room, r: Rect, reserved: Set<number>): RoomChest[] {
  const spots: RoomChest[] = []
  for (let y = r.y; y < r.y + r.h; y++) {
    for (let x = r.x; x < r.x + r.w; x++) {
      if (room.walls[y * room.width + x] || reserved.has(y * room.width + x)) continue
      const facing = chestFacing(room, x, y)
      if (facing !== null) spots.push({ x, y, facing })
    }
  }
  return spots
}

/**
 * Puts a chest on the first spot where it walls nothing off; reserves its front tile.
 * ponytail: a flood fill per spot tried; fine on 80x60, most first spots pass.
 */
function placeChest(room: Room, spots: RoomChest[], contents: RoomChest['contents'], reserved: Set<number>): boolean {
  for (const s of spots) {
    const i = s.y * room.width + s.x
    room.walls[i] = true
    if (allFloorReachable(room)) {
      const [dx, dy] = STEPS[s.facing]
      reserved.add(i)
      reserved.add(i + dy * room.width + dx)
      room.chests.push(contents ? { ...s, contents } : s)
      return true
    }
    room.walls[i] = false
  }
  return false
}

/**
 * Puts tables with chairs and runs of barrels in the rooms. A prop blocks its tile, so every
 * group is tried as a whole and kept only if all floor is still reachable from the hero:
 * props can never wall off a room, a corridor, a chest or the exit. `reserved` tiles (spawns, exit, chest fronts) stay clear.
 */
function furnish(room: Room, rooms: Rect[], rng: Rng, o: PropOptions, reserved: Set<number>): void {
  const pick = <T,>(xs: T[]): T => xs[rng.int(0, xs.length - 1)]
  const turn = () => rng.int(0, 3) as Prop['turn']

  const tryPlace = (group: Prop[]) => {
    const cells = group.map((p) => p.y * room.width + p.x)
    if (cells.some((i) => room.walls[i] || reserved.has(i))) return
    for (const i of cells) room.walls[i] = true
    if (allFloorReachable(room)) room.props.push(...group)
    else for (const i of cells) room.walls[i] = false
  }

  for (const r of rooms) {
    // The table keeps one tile from the room's edge, so all its chairs are inside the room.
    if (r.w >= 3 && r.h >= 3 && rng.next() < o.tables.chance) {
      const x = rng.int(r.x + 1, r.x + r.w - 2)
      const y = rng.int(r.y + 1, r.y + r.h - 2)
      const group: Prop[] = [{ x, y, kind: pick(o.tables.kinds), turn: turn() }]
      const sides = [0, 1, 2, 3]
      for (let n = rng.int(o.tables.chairs.min, o.tables.chairs.max); n > 0; n--) {
        const side = sides.splice(rng.int(0, sides.length - 1), 1)[0]
        const [dx, dy] = STEPS[side]
        group.push({ x: x + dx, y: y + dy, kind: 'chair', turn: ((side + 2) % 4) as Prop['turn'] })
      }
      tryPlace(group)
    }

    // Barrels stand in a row along one of the room's walls.
    for (let g = rng.int(o.barrels.groupsPerRoom.min, o.barrels.groupsPerRoom.max); g > 0; g--) {
      const alongX = rng.next() < 0.5
      const length = rng.int(o.barrels.size.min, o.barrels.size.max)
      const group: Prop[] = []
      if (alongX) {
        const y = rng.next() < 0.5 ? r.y : r.y + r.h - 1
        const x0 = rng.int(r.x, Math.max(r.x, r.x + r.w - length))
        for (let x = x0; x < Math.min(x0 + length, r.x + r.w); x++) group.push({ x, y, kind: pick(o.barrels.kinds), turn: turn() })
      } else {
        const x = rng.next() < 0.5 ? r.x : r.x + r.w - 1
        const y0 = rng.int(r.y, Math.max(r.y, r.y + r.h - length))
        for (let y = y0; y < Math.min(y0 + length, r.y + r.h); y++) group.push({ x, y, kind: pick(o.barrels.kinds), turn: turn() })
      }
      tryPlace(group)
    }
  }
}

/** True if every floor tile can be walked to from the hero's spawn (4-way steps). */
function allFloorReachable(room: Room): boolean {
  const seen = new Uint8Array(room.walls.length)
  const start = Math.floor(room.heroSpawn.y) * room.width + Math.floor(room.heroSpawn.x)
  seen[start] = 1
  const queue = [start]
  for (let q = 0; q < queue.length; q++) {
    const i = queue[q]
    for (const n of [i + 1, i - 1, i + room.width, i - room.width]) {
      if (!seen[n] && !room.walls[n]) {
        seen[n] = 1
        queue.push(n)
      }
    }
  }
  return room.walls.every((wall, i) => wall || seen[i])
}
