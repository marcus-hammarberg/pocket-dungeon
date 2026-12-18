import type { ItemSpec, MonsterSpawn, Prop, Room, RoomChest, RoomItem, Turn, Vec } from './types'

/** Extra tile letters: a monster spawn of that kind, a prop of that kind (which blocks its tile, turn 0), or an item on the floor. */
export interface Legend {
  monsters?: Record<string, string>
  props?: Record<string, string>
  /** A string is a Plain item of that base; an object is a rolled item. */
  items?: Record<string, string | ItemSpec>
  /** Monster letter → what that monster drops on death, as in `items`. */
  drops?: Record<string, string | ItemSpec>
  /** Chest letter → "key" or the item inside, as in `items`. */
  chests?: Record<string, string | ItemSpec>
}

/** Grid steps for a Turn: 0 +x, 1 +y, 2 -x, 3 -y. */
export const STEPS = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
] as const

/**
 * The way a chest on tile x, y faces: its one open side, with a wall behind it and floor in front.
 * Null in a corner (two ways), in the open (no wall behind) or walled in (no floor in front).
 */
export function chestFacing(room: Room, x: number, y: number): Turn | null {
  const ways = ([0, 1, 2, 3] as const).filter((t) => {
    const [dx, dy] = STEPS[t]
    return isWall(room, x - dx + 0.5, y - dy + 0.5) && !isWall(room, x + dx + 0.5, y + dy + 0.5)
  })
  return ways.length === 1 ? ways[0] : null
}

const spec = (item: string | ItemSpec): ItemSpec => (typeof item === 'string' ? { base: item } : item)

/**
 * `#` wall, `.` floor, `H` hero spawn, `K` key, `E` exit, plus the legend's letters
 * (default: `M` monster of kind "grunt"). All but `#` and props are floor.
 */
export function parseRoom(lines: string[], legend: Legend = { monsters: { M: 'grunt' } }): Room {
  const monsterKinds = legend.monsters ?? {}
  const propKinds = legend.props ?? {}
  const itemIds = legend.items ?? {}
  const chestIds = legend.chests ?? {}
  const height = lines.length
  const width = lines[0]?.length ?? 0
  const walls: boolean[] = []
  const monsterSpawns: MonsterSpawn[] = []
  const keys: Vec[] = []
  const props: Prop[] = []
  const items: RoomItem[] = []
  const chests: RoomChest[] = []
  let heroSpawn: Vec | undefined
  let exit: Vec | null = null

  lines.forEach((line, y) => {
    if (line.length !== width) {
      throw new Error(`Room row ${y} has length ${line.length}, expected ${width}`)
    }
    for (let x = 0; x < width; x++) {
      const tile = line[x]
      const monster = monsterKinds[tile]
      const prop = propKinds[tile]
      const item = itemIds[tile]
      const chest = chestIds[tile]
      if (chest) chests.push({ x, y, facing: 0, contents: chest === 'key' ? 'key' : spec(chest) })
      if (!'#.HKE'.includes(tile) && !monster && !prop && !item && !chest) throw new Error(`Unknown room tile '${tile}' at ${x},${y}`)
      walls.push(tile === '#' || !!prop)
      const centre = { x: x + 0.5, y: y + 0.5 }
      if (tile === 'H') heroSpawn = centre
      const drop = legend.drops?.[tile]
      if (monster) monsterSpawns.push({ ...centre, kind: monster, ...(drop && { drop: spec(drop) }) })
      if (prop) props.push({ x, y, kind: prop, turn: 0 })
      if (item) items.push({ ...centre, item: spec(item) })
      if (tile === 'K') keys.push(centre)
      if (tile === 'E') {
        if (exit) throw new Error(`Room has a second exit at ${x},${y}`)
        exit = centre
      }
    }
  })

  if (!heroSpawn) throw new Error('Room has no hero spawn (H)')
  const room = { width, height, walls, props, heroSpawn, monsterSpawns, keys, exit, items, chests }
  // Chests block their tiles first, so no chest can face into another.
  for (const c of chests) walls[c.y * width + c.x] = true
  for (const c of chests) {
    const facing = chestFacing(room, c.x, c.y)
    if (facing === null) throw new Error(`Chest at ${c.x},${c.y} has no single open side to face`)
    c.facing = facing
  }
  return room
}

export function isWall(room: Room, x: number, y: number): boolean {
  const tx = Math.floor(x)
  const ty = Math.floor(y)
  if (tx < 0 || ty < 0 || tx >= room.width || ty >= room.height) return true
  return room.walls[ty * room.width + tx]
}
