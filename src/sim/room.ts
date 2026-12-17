import type { MonsterSpawn, Prop, Room, Vec } from './types'

/** Extra tile letters: a monster spawn of that kind, or a prop of that kind (which blocks its tile, turn 0). */
export interface Legend {
  monsters?: Record<string, string>
  props?: Record<string, string>
}

/**
 * `#` wall, `.` floor, `H` hero spawn, `K` key, `E` exit, plus the legend's letters
 * (default: `M` monster of kind "grunt"). All but `#` and props are floor.
 */
export function parseRoom(lines: string[], legend: Legend = { monsters: { M: 'grunt' } }): Room {
  const monsterKinds = legend.monsters ?? {}
  const propKinds = legend.props ?? {}
  const height = lines.length
  const width = lines[0]?.length ?? 0
  const walls: boolean[] = []
  const monsterSpawns: MonsterSpawn[] = []
  const keys: Vec[] = []
  const props: Prop[] = []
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
      if (!'#.HKE'.includes(tile) && !monster && !prop) throw new Error(`Unknown room tile '${tile}' at ${x},${y}`)
      walls.push(tile === '#' || !!prop)
      const centre = { x: x + 0.5, y: y + 0.5 }
      if (tile === 'H') heroSpawn = centre
      if (monster) monsterSpawns.push({ ...centre, kind: monster })
      if (prop) props.push({ x, y, kind: prop, turn: 0 })
      if (tile === 'K') keys.push(centre)
      if (tile === 'E') {
        if (exit) throw new Error(`Room has a second exit at ${x},${y}`)
        exit = centre
      }
    }
  })

  if (!heroSpawn) throw new Error('Room has no hero spawn (H)')
  return { width, height, walls, props, heroSpawn, monsterSpawns, keys, exit }
}

export function isWall(room: Room, x: number, y: number): boolean {
  const tx = Math.floor(x)
  const ty = Math.floor(y)
  if (tx < 0 || ty < 0 || tx >= room.width || ty >= room.height) return true
  return room.walls[ty * room.width + tx]
}
