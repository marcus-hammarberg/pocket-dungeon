import { isWall } from '../sim/room'
import type { Room } from '../sim/types'
import { DIRS, type Dir, type TileId } from './assets'

export interface Piece {
  /** The cell the piece is drawn on. */
  x: number
  y: number
  id: TileId
  dir: Dir
  /** Ground depth (x + y) of the point the piece is sorted by. */
  depth: number
  /** A floor tile, plain or varied: drawn under keys, items and everything standing. */
  flat?: true
}

/** Look settings from src/content/decor.json. A tile listed twice is picked twice as often. */
export interface Decor {
  floor: {
    /** Single worn stone tiles. */
    worn: { chance: number; tiles: string[] }
    /** Blotches of another material: the map is cut into size × size blocks, `chance` of them get one. */
    patches: { chance: number; size: number; fill: number; materials: string[][] }
  }
  /** Variants for full walls. */
  wall: { chance: number; tiles: string[] }
}

const NO_DECOR: Decor = {
  floor: { worn: { chance: 0, tiles: [] }, patches: { chance: 0, size: 1, fill: 0, materials: [] } },
  wall: { chance: 0, tiles: [] },
}

/**
 * Prop.turn and Chest.facing (0 +x, 1 +y, 2 -x, 3 -y: the way its front points) to the pack's rotation suffix,
 * checked by eye on the chairs. Kenney's chests share the convention: chair_N and chestOpen_N both have their back
 * (backrest, hinged lid) on the upper left, _E both on the upper right.
 */
export const TURN_DIR: Dir[] = ['N', 'E', 'S', 'W']

/**
 * Which Kenney pieces to draw where. Kenney walls are thin slabs on one edge of a cell, so they
 * stand on the edges of floor cells that face a wall: pieces meeting at a room corner then share
 * a cell and overlap cleanly. Rotation suffix per edge, measured from the art and checked with
 * ?debug=grid: −x → E, −y → S, +x → W, +y → N. Columns sit on a vertex: top S, bottom N, left E, right W;
 * the bottom one joins two half walls, so it is squashed to their height.
 *
 * Walls behind the floor (−x, −y) are full height; walls between the floor and the camera
 * (+x, +y) are half height so they don't hide the hero. Props and chests stand on floor like anything
 * else: the sim marks their tiles as walls, but no wall slabs are drawn around them. A chest is drawn closed here;
 * the renderer swaps in the open texture once it is opened.
 *
 * Variation (worn tiles, dirt and plank patches, aged walls) comes from a hash of the seed and the
 * cell, so the same seed always looks the same. It is look only; the sim never sees it.
 */
export function pickPieces(room: Room, seed = 0, decor: Decor = NO_DECOR): Piece[] {
  const pieces: Piece[] = []
  const props = new Map(room.props.map((p) => [p.y * room.width + p.x, p]))
  const chests = new Map(room.chests.map((c) => [c.y * room.width + c.x, c]))
  const onFloor = (i: number) => props.has(i) || chests.has(i)
  const exit = room.exit && { x: Math.floor(room.exit.x), y: Math.floor(room.exit.y) }
  const hash = (x: number, y: number, salt: number) => noise(seed, x, y, salt)
  const pick = <T,>(xs: T[], r: number): T => xs[Math.floor(r * xs.length)]
  const { worn, patches } = decor.floor

  for (let y = 0; y < room.height; y++) {
    for (let x = 0; x < room.width; x++) {
      const prop = props.get(y * room.width + x)
      const chest = chests.get(y * room.width + x)
      if (isWall(room, x, y) && !prop && !chest) continue
      const d = x + y
      const add = (id: string, dir: Dir, depth: number) => pieces.push({ x, y, id: id as TileId, dir, depth })
      const wall = (dx: number, dy: number) => isWall(room, x + dx, y + dy) && !onFloor((y + dy) * room.width + x + dx)

      const bx = Math.floor(x / patches.size)
      const by = Math.floor(y / patches.size)
      let floor = 'floor'
      if (hash(bx, by, 1) < patches.chance) {
        if (hash(x, y, 2) < patches.fill) floor = pick(pick(patches.materials, hash(bx, by, 3)), hash(x, y, 4))
      } else if (hash(x, y, 5) < worn.chance) floor = pick(worn.tiles, hash(x, y, 6))
      add(floor, floor === 'floor' ? 'N' : pick(DIRS, hash(x, y, 7)), d + 1)
      pieces[pieces.length - 1].flat = true
      if (exit && exit.x === x && exit.y === y) add('exit', 'S', d + 1)
      if (prop) add(prop.kind, TURN_DIR[prop.turn], d + 1)
      if (chest) add('chestClosed', TURN_DIR[chest.facing], d + 1)

      // Back edges sort just behind anything standing in the cell; front edges just in front of it.
      const fullWall = (dir: Dir, salt: number) =>
        add(hash(x, y, salt) < decor.wall.chance ? pick(decor.wall.tiles, hash(x, y, salt + 1)) : 'wall', dir, d + 0.5)
      if (wall(-1, 0) && wall(0, -1)) add('wallCorner', 'S', d + 0.5)
      else if (wall(-1, 0)) fullWall('E', 8)
      else if (wall(0, -1)) fullWall('S', 10)
      if (wall(1, 0)) add('wallHalf', 'W', d + 1.5)
      if (wall(0, 1)) add('wallHalf', 'N', d + 1.5)

      // An outward wall corner diagonal to this cell, with floor on both sides of it, leaves a
      // square gap where the two slabs meet: fill it with a column on the shared vertex.
      if (wall(-1, -1) && !wall(-1, 0) && !wall(0, -1)) add('column', 'S', d)
      if (wall(1, 1) && !wall(1, 0) && !wall(0, 1)) add('columnHalf', 'N', d + 2) // between two half walls
      if (wall(-1, 1) && !wall(-1, 0) && !wall(0, 1)) add('column', 'E', d + 1)
      if (wall(1, -1) && !wall(1, 0) && !wall(0, -1)) add('column', 'W', d + 1)
    }
  }
  return pieces
}

/** A number in [0, 1) from integers, the same every time: per-cell randomness without RNG state. */
function noise(seed: number, x: number, y: number, salt: number): number {
  let h = Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(x, 0x27d4eb2d) ^ Math.imul(y, 0x165667b1) ^ Math.imul(salt, 0x61c88647)
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d)
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39)
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296
}
