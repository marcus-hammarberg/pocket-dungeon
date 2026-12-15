import { describe, expect, it } from 'vitest'
import dungeon from '../content/dungeon.json'
import { generateDungeon } from './generate'
import { isWall } from './room'
import type { Room, Vec } from './types'

/** Every tile reachable from `from` by 4-way steps over floor. */
function reachable(room: Room, from: Vec): Set<number> {
  const start = Math.floor(from.y) * room.width + Math.floor(from.x)
  const seen = new Set([start])
  const queue = [start]
  while (queue.length > 0) {
    const i = queue.pop()!
    const x = i % room.width
    const y = (i - x) / room.width
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const n = (y + dy) * room.width + (x + dx)
      if (!isWall(room, x + dx, y + dy) && !seen.has(n)) {
        seen.add(n)
        queue.push(n)
      }
    }
  }
  return seen
}

describe('generateDungeon', () => {
  it('same seed gives the same dungeon, different seeds differ', () => {
    expect(generateDungeon(1, dungeon)).toEqual(generateDungeon(1, dungeon))
    expect(generateDungeon(1, dungeon).room.walls).not.toEqual(generateDungeon(2, dungeon).room.walls)
  })

  it('every seed gives a connected, walled dungeon with sensible spawns', () => {
    for (let seed = 1; seed <= 300; seed++) {
      const { room, rooms } = generateDungeon(seed, dungeon)
      const at = `seed ${seed}`
      expect(rooms.length, at).toBeGreaterThanOrEqual(2)

      const reach = reachable(room, room.heroSpawn)
      const unreachable = room.walls.filter((wall, i) => !wall && !reach.has(i)).length
      expect(unreachable, at).toBe(0)

      for (let x = 0; x < room.width; x++) {
        expect(room.walls[x] && room.walls[(room.height - 1) * room.width + x], at).toBe(true)
      }
      for (let y = 0; y < room.height; y++) {
        expect(room.walls[y * room.width] && room.walls[y * room.width + room.width - 1], at).toBe(true)
      }

      const start = rooms[0]
      expect(room.monsterSpawns.length, at).toBeLessThanOrEqual((rooms.length - 1) * dungeon.monstersPerRoom.max)
      for (const m of room.monsterSpawns) {
        expect(isWall(room, m.x, m.y), at).toBe(false)
        const inStartRoom = m.x >= start.x && m.x < start.x + start.w && m.y >= start.y && m.y < start.y + start.h
        expect(inStartRoom, at).toBe(false)
      }
    }
  })

  it('rejects settings where rooms cannot fit', () => {
    expect(() => generateDungeon(1, { ...dungeon, width: 10, height: 10 })).toThrow(/roomSize/)
  })
})
