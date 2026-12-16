import { describe, expect, it } from 'vitest'
import dungeon from '../content/dungeon.json'
import { farthestRoom, generateDungeon, type Rect } from './generate'
import { isWall, parseRoom } from './room'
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
    const inRect = (p: Vec, r: Rect) => p.x >= r.x && p.x < r.x + r.w && p.y >= r.y && p.y < r.y + r.h
    for (let seed = 1; seed <= 300; seed++) {
      const { room, rooms } = generateDungeon(seed, dungeon)
      const at = `seed ${seed}`
      const roomOf = (p: Vec) => rooms.findIndex((r) => inRect(p, r))
      expect(rooms.length, at).toBeGreaterThanOrEqual(5)

      const reach = reachable(room, room.heroSpawn)
      const unreachable = room.walls.filter((wall, i) => !wall && !reach.has(i)).length
      expect(unreachable, at).toBe(0)

      for (let x = 0; x < room.width; x++) {
        expect(room.walls[x] && room.walls[(room.height - 1) * room.width + x], at).toBe(true)
      }
      for (let y = 0; y < room.height; y++) {
        expect(room.walls[y * room.width] && room.walls[y * room.width + room.width - 1], at).toBe(true)
      }

      expect(room.monsterSpawns.length, at).toBeLessThanOrEqual((rooms.length - 1) * dungeon.monstersPerRoom.max)
      for (const m of room.monsterSpawns) {
        expect(isWall(room, m.x, m.y), at).toBe(false)
        expect(roomOf(m), at).not.toBe(0)
      }

      // The goal: an exit in the farthest room, 3 keys in 3 other rooms, all reachable.
      const tile = (p: Vec) => Math.floor(p.y) * room.width + Math.floor(p.x)
      expect(room.exit, at).not.toBeNull()
      const exit = room.exit!
      const exitRoom = roomOf(exit)
      expect(exitRoom, at).toBe(farthestRoom(room, rooms, room.heroSpawn))
      expect(exitRoom, at).not.toBe(0)
      expect(reach.has(tile(exit)), at).toBe(true)

      expect(room.keys.length, at).toBe(3)
      const keyRooms = room.keys.map(roomOf)
      expect(new Set(keyRooms).size, at).toBe(3)
      for (const [i, k] of room.keys.entries()) {
        expect(keyRooms[i], at).not.toBe(-1)
        expect(keyRooms[i], at).not.toBe(0)
        expect(keyRooms[i], at).not.toBe(exitRoom)
        expect(reach.has(tile(k)), at).toBe(true)
      }
    }
  })

  it('rejects settings where rooms cannot fit', () => {
    expect(() => generateDungeon(1, { ...dungeon, width: 10, height: 10 })).toThrow(/roomSize/)
    expect(() => generateDungeon(1, { ...dungeon, maxRooms: 4 })).toThrow(/need 5/)
  })
})

describe('farthestRoom', () => {
  it('picks the longest walk, not the longest straight line or the last room', () => {
    // From H: (3,1) is 2 tiles away in a straight line but a 6-step walk around the wall;
    // (3,3) is further in a straight line (2.8) but only a 4-step walk.
    const room = parseRoom(['#####', '#H#.#', '#.#.#', '#...#', '#####'])
    const one = (x: number, y: number): Rect => ({ x, y, w: 1, h: 1 })
    expect(farthestRoom(room, [one(1, 1), one(3, 1), one(3, 3)], room.heroSpawn)).toBe(1)
  })
})
