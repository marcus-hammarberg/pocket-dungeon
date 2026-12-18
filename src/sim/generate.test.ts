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
    const kinds = new Set<string>()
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
        expect(Object.keys(dungeon.monsters), at).toContain(m.kind)
        kinds.add(m.kind)
        expect(isWall(room, m.x, m.y), at).toBe(false)
        expect(roomOf(m), at).not.toBe(0)
      }

      // The goal: an exit in the farthest room, 3 keys in 3 other rooms, all reachable.
      const tile = (p: Vec) => Math.floor(p.y) * room.width + Math.floor(p.x)
      expect(room.exit, at).not.toBeNull()
      const exit = room.exit!
      const exitRoom = roomOf(exit)
      // The exit is chosen before chests and props go in, so measure the walk on the map without them.
      const placed = [...room.props, ...room.chests]
      const bare = { ...room, walls: room.walls.map((w, i) => w && !placed.some((p) => p.y * room.width + p.x === i)) }
      expect(exitRoom, at).toBe(farthestRoom(bare, rooms, room.heroSpawn))
      expect(exitRoom, at).not.toBe(0)
      expect(reach.has(tile(exit)), at).toBe(true)

      // Every key is in a chest: 3 key chests in 3 rooms, never the start or exit room.
      expect(room.keys, at).toEqual([])
      const keyChests = room.chests.filter((c) => c.contents === 'key')
      expect(keyChests.length, at).toBe(3)
      const keyRooms = keyChests.map(roomOf)
      expect(new Set(keyRooms).size, at).toBe(3)
      for (const r of keyRooms) expect([-1, 0, exitRoom], at).not.toContain(r)

      // 2–3 loot chests, contents rolled later (rollDrops), never in the start room.
      const loot = room.chests.filter((c) => c.contents !== 'key')
      expect(loot.length, at).toBeGreaterThanOrEqual(dungeon.chests.loot.min)
      expect(loot.length, at).toBeLessThanOrEqual(dungeon.chests.loot.max)
      for (const c of loot) {
        expect(c.contents, at).toBeUndefined()
        expect([-1, 0], at).not.toContain(roomOf(c))
      }

      // Every chest: blocks its tile, a wall behind it, and a reachable floor tile in front.
      for (const c of room.chests) {
        const [dx, dy] = [[1, 0], [0, 1], [-1, 0], [0, -1]][c.facing]
        expect(room.walls[c.y * room.width + c.x], at).toBe(true)
        expect(isWall(room, c.x - dx + 0.5, c.y - dy + 0.5), at).toBe(true)
        expect(reach.has((c.y + dy) * room.width + c.x + dx), at).toBe(true)
      }
    }
    expect([...kinds].sort()).toEqual(Object.keys(dungeon.monsters).sort())
  })

  it('furnishes rooms with props that block their tile but never a spawn, chest, chest front, exit or the way through', () => {
    const tile = (p: Vec) => Math.floor(p.y) * 80 + Math.floor(p.x)
    let tables = 0
    for (let seed = 1; seed <= 300; seed++) {
      const { room, rooms } = generateDungeon(seed, dungeon)
      const at = `seed ${seed}`
      const fronts = room.chests.map((c) => {
        const [dx, dy] = [[1, 0], [0, 1], [-1, 0], [0, -1]][c.facing]
        return { x: c.x + dx, y: c.y + dy }
      })
      const reserved = new Set([room.heroSpawn, ...room.monsterSpawns, ...room.chests, ...fronts, room.exit!].map(tile))
      for (const p of room.props) {
        const i = p.y * room.width + p.x
        expect(room.walls[i], at).toBe(true)
        expect(reserved.has(i), at).toBe(false)
        expect(rooms.some((r) => p.x >= r.x && p.x < r.x + r.w && p.y >= r.y && p.y < r.y + r.h), at).toBe(true)
        if (p.kind !== 'chair') continue
        // A chair is turned toward its table: turn 0 +x, 1 +y, 2 -x, 3 -y.
        const [dx, dy] = [[1, 0], [0, 1], [-1, 0], [0, -1]][p.turn]
        const facing = room.props.find((q) => q.x === p.x + dx && q.y === p.y + dy)
        expect(facing?.kind, at).toMatch(/^table/)
      }
      tables += room.props.filter((p) => p.kind.startsWith('table')).length
    }
    // Connectivity with props in place is covered by the test above: props are walls.
    expect(tables).toBeGreaterThan(100)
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
