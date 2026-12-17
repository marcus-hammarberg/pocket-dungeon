import { describe, expect, it } from 'vitest'
import testLevel from '../content/test-level.json'
import items from '../content/items.json'
import units from '../content/units.json'
import { findPath } from './path'
import { isWall, parseRoom } from './room'
import { createWorld } from './world'

describe('parseRoom', () => {
  it('reads keys and the exit, both on floor', () => {
    const room = parseRoom(['######', '#HKEK#', '######'])
    expect(room.keys).toEqual([{ x: 2.5, y: 1.5 }, { x: 4.5, y: 1.5 }])
    expect(room.exit).toEqual({ x: 3.5, y: 1.5 })
    expect(isWall(room, 3.5, 1.5)).toBe(false)
  })

  it('has no keys and no exit unless the map says so', () => {
    const room = parseRoom(['H.'])
    expect(room.keys).toEqual([])
    expect(room.exit).toBeNull()
  })

  it('rejects two exits', () => {
    expect(() => parseRoom(['HEE'])).toThrow(/exit/)
  })

  it('reads size, walls and spawns', () => {
    const room = parseRoom(['####', '#HM#', '####'])
    expect(room.width).toBe(4)
    expect(room.height).toBe(3)
    expect(room.heroSpawn).toEqual({ x: 1.5, y: 1.5 })
    expect(room.monsterSpawns).toEqual([{ x: 2.5, y: 1.5, kind: 'grunt' }])
    expect(isWall(room, 0.5, 0.5)).toBe(true)
    expect(isWall(room, 1.9, 1.1)).toBe(false)
  })

  it('treats everything outside the room as wall', () => {
    const room = parseRoom(['H.'])
    expect(isWall(room, -0.1, 0)).toBe(true)
    expect(isWall(room, 2, 0)).toBe(true)
    expect(isWall(room, 0, 1)).toBe(true)
  })

  it('rejects ragged rows, unknown tiles and a missing hero spawn', () => {
    expect(() => parseRoom(['H..', '..'])).toThrow(/length/)
    expect(() => parseRoom(['H?'])).toThrow(/Unknown room tile/)
    expect(() => parseRoom(['..'])).toThrow(/hero spawn/)
  })
})

describe('the shipped test level (?level=test)', () => {
  const room = parseRoom(testLevel.tiles, testLevel)

  it('has 3 keys, an exit, every monster kind and props', () => {
    expect(room.keys).toHaveLength(3)
    expect(room.exit).not.toBeNull()
    expect(new Set(room.monsterSpawns.map((m) => m.kind))).toEqual(new Set(Object.keys(units.monsters)))
    expect(room.props.length).toBeGreaterThan(0)
    expect(() => createWorld(room, units.hero, units.monsters, items)).not.toThrow()
  })

  it('has a weapon on the floor and a monster that drops a better one', () => {
    const dps = (id: string) => items[id as keyof typeof items].damage / items[id as keyof typeof items].attackCooldown
    const floor = room.items.map((i) => i.item)
    const drops = room.monsterSpawns.flatMap((m) => m.drop ?? [])
    expect(floor).toHaveLength(1)
    expect(drops).toHaveLength(1)
    expect(dps(floor[0])).toBeGreaterThan(units.hero.damage / units.hero.attackCooldown)
    expect(dps(drops[0])).toBeGreaterThan(dps(floor[0]))
  })

  it('can reach every key and the exit from the hero spawn', () => {
    for (const goal of [...room.keys, room.exit!]) {
      expect(findPath(room, room.heroSpawn, goal), `${goal.x},${goal.y}`).not.toBeNull()
    }
  })
})
