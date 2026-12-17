import type { MonsterSpawn, Room, Vec } from './types'

/** `#` wall, `.` floor, `H` hero spawn, `M` monster spawn (kind "grunt"), `K` key, `E` exit (all but `#` are floor). */
export function parseRoom(lines: string[]): Room {
  const height = lines.length
  const width = lines[0]?.length ?? 0
  const walls: boolean[] = []
  const monsterSpawns: MonsterSpawn[] = []
  const keys: Vec[] = []
  let heroSpawn: Vec | undefined
  let exit: Vec | null = null

  lines.forEach((line, y) => {
    if (line.length !== width) {
      throw new Error(`Room row ${y} has length ${line.length}, expected ${width}`)
    }
    for (let x = 0; x < width; x++) {
      const tile = line[x]
      if (!'#.HMKE'.includes(tile)) throw new Error(`Unknown room tile '${tile}' at ${x},${y}`)
      walls.push(tile === '#')
      const centre = { x: x + 0.5, y: y + 0.5 }
      if (tile === 'H') heroSpawn = centre
      if (tile === 'M') monsterSpawns.push({ ...centre, kind: 'grunt' })
      if (tile === 'K') keys.push(centre)
      if (tile === 'E') {
        if (exit) throw new Error(`Room has a second exit at ${x},${y}`)
        exit = centre
      }
    }
  })

  if (!heroSpawn) throw new Error('Room has no hero spawn (H)')
  return { width, height, walls, props: [], heroSpawn, monsterSpawns, keys, exit }
}

export function isWall(room: Room, x: number, y: number): boolean {
  const tx = Math.floor(x)
  const ty = Math.floor(y)
  if (tx < 0 || ty < 0 || tx >= room.width || ty >= room.height) return true
  return room.walls[ty * room.width + tx]
}
