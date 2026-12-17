import { describe, expect, it } from 'vitest'
import testLevel from '../content/test-level.json'
import items from '../content/items.json'
import units from '../content/units.json'
import { dps, makeItem } from './item'
import { findPath } from './path'
import type { ItemSpec, WeaponItem } from './types'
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

  it('shows every rarity: a Plain dagger on the floor, a Fine drop from the spider, a Rare from the zombie, each better than the last', () => {
    const weapon = (spec: ItemSpec) => makeItem(spec, items) as WeaponItem
    const drop = (kind: string) => room.monsterSpawns.find((m) => m.kind === kind)!.drop!
    const [dagger, fine, rare] = [weapon(room.items[0].item), weapon(drop('spider')), weapon(drop('zombie'))]
    expect([dagger.name, dagger.rarity, fine.rarity, rare.rarity]).toEqual(['Dagger', 'plain', 'fine', 'rare'])
    expect(rare.name).toBe('Honed Mace of Wasps')
    expect(dps(dagger)).toBeGreaterThan(dps(units.hero))
    expect(dps(fine)).toBeGreaterThan(dps(dagger))
    expect(dps(rare)).toBeGreaterThan(dps(fine))
  })

  it('has a Padded vest on the floor and a slime that drops a Leather coat of the Bear', () => {
    const names = (specs: ItemSpec[]) => specs.map((s) => makeItem(s, items).name)
    expect(names(room.items.map((i) => i.item))).toEqual(['Dagger', 'Padded vest'])
    expect(names(room.monsterSpawns.flatMap((m) => m.drop ?? []))).toContain('Leather coat of the Bear')
    expect(room.monsterSpawns.filter((m) => m.drop)).toHaveLength(3)
  })

  it('can reach every key and the exit from the hero spawn', () => {
    for (const goal of [...room.keys, room.exit!]) {
      expect(findPath(room, room.heroSpawn, goal), `${goal.x},${goal.y}`).not.toBeNull()
    }
  })
})
