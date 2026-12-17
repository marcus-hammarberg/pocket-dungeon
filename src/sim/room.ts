import type { ItemSpec, MonsterSpawn, Prop, Room, RoomItem, Vec } from './types'

/** Extra tile letters: a monster spawn of that kind, a prop of that kind (which blocks its tile, turn 0), or an item on the floor. */
export interface Legend {
  monsters?: Record<string, string>
  props?: Record<string, string>
  /** A string is a Plain item of that base; an object is a rolled item. */
  items?: Record<string, string | ItemSpec>
  /** Monster letter → what that monster drops on death, as in `items`. */
  drops?: Record<string, string | ItemSpec>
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
  const height = lines.length
  const width = lines[0]?.length ?? 0
  const walls: boolean[] = []
  const monsterSpawns: MonsterSpawn[] = []
  const keys: Vec[] = []
  const props: Prop[] = []
  const items: RoomItem[] = []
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
      if (!'#.HKE'.includes(tile) && !monster && !prop && !item) throw new Error(`Unknown room tile '${tile}' at ${x},${y}`)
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
  return { width, height, walls, props, heroSpawn, monsterSpawns, keys, exit, items }
}

export function isWall(room: Room, x: number, y: number): boolean {
  const tx = Math.floor(x)
  const ty = Math.floor(y)
  if (tx < 0 || ty < 0 || tx >= room.width || ty >= room.height) return true
  return room.walls[ty * room.width + tx]
}
