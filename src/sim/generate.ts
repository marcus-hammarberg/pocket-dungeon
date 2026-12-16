import { createRng } from './rng'
import type { Room, Vec } from './types'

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
 * Rooms and corridors: place random non-overlapping rooms, then join each room to the
 * previous one with an L-shaped corridor, so every room is reachable by construction.
 * The hero starts in the first room; monsters spawn in the others.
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
  if (rooms.length < 2) throw new Error(`Only ${rooms.length} room(s) fit; make the map bigger or rooms smaller`)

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

  const monsterSpawns: Vec[] = []
  for (const r of rooms.slice(1)) {
    const count = Math.min(rng.int(o.monstersPerRoom.min, o.monstersPerRoom.max), r.w * r.h)
    const used = new Set<number>()
    while (used.size < count) {
      const x = rng.int(r.x, r.x + r.w - 1)
      const y = rng.int(r.y, r.y + r.h - 1)
      if (used.has(y * o.width + x)) continue
      used.add(y * o.width + x)
      monsterSpawns.push({ x: x + 0.5, y: y + 0.5 })
    }
  }

  const start = centre(rooms[0])
  return {
    room: {
      width: o.width,
      height: o.height,
      walls,
      heroSpawn: { x: start.x + 0.5, y: start.y + 0.5 },
      monsterSpawns,
      keys: [],
      exit: null,
    },
    rooms,
  }
}
