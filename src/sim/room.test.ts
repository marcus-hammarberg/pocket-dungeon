import { describe, expect, it } from 'vitest'
import testLevel from '../content/test-level.json'
import items from '../content/items.json'
import units from '../content/units.json'
import { dps, makeItem } from './item'
import type { ItemSpec, WeaponItem } from './types'
import { isWall, parseRoom } from './room'
import { run } from './test-fixtures'
import { createWorld, keysHeld } from './world'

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

  it('reads chests from the legend: a key or an item, blocking their tile, facing their one open side', () => {
    const shirt = { base: 'chainShirt', prefix: { id: 'sturdy', value: 10 } }
    const room = parseRoom(['#####', '#.k.#', '#H..#', '#.c.#', '#####'], { chests: { k: 'key', c: shirt } })
    expect(room.chests).toEqual([
      { x: 2, y: 1, facing: 1, contents: 'key' },
      { x: 2, y: 3, facing: 3, contents: shirt },
    ])
    expect(room.keys).toEqual([])
    expect(isWall(room, 2.5, 1.5)).toBe(true)
    expect(parseRoom(['###', '#c#', '#H#'], { chests: { c: 'dagger' } }).chests[0]).toMatchObject({ facing: 1, contents: { base: 'dagger' } })
  })

  it('rejects a chest with no single open side', () => {
    const chests = { chests: { c: 'key' } }
    expect(() => parseRoom(['####', '#c.#', '#.H#', '####'], chests)).toThrow(/open side/) // a corner: two ways it could face
    expect(() => parseRoom(['#####', '#...#', '#.c.#', '#..H#', '#####'], chests)).toThrow(/open side/) // no wall behind it
    expect(() => parseRoom(['#####', '#c#H#', '#####'], chests)).toThrow(/open side/) // walled in
  })

  it('rejects ragged rows, unknown tiles and a missing hero spawn', () => {
    expect(() => parseRoom(['H..', '..'])).toThrow(/length/)
    expect(() => parseRoom(['H?'])).toThrow(/Unknown room tile/)
    expect(() => parseRoom(['..'])).toThrow(/hero spawn/)
  })
})

describe('the shipped test level (?level=test)', () => {
  const room = parseRoom(testLevel.tiles, testLevel)

  it('has 3 keys in chests, an exit, every monster kind and props', () => {
    expect(room.keys).toEqual([])
    expect(room.chests.filter((c) => c.contents === 'key')).toHaveLength(3)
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
    expect(names(room.items.map((i) => i.item))).toEqual(['Dagger', 'Leather coat', 'Dagger', 'Padded vest'])
    expect(names(room.monsterSpawns.flatMap((m) => m.drop ?? []))).toContain('Leather coat of the Bear')
    expect(room.monsterSpawns.filter((m) => m.drop)).toHaveLength(3)
  })

  it('fills the 3 pouches near the start, then a fourth pickup stays on the floor', () => {
    const w = createWorld({ ...room, monsterSpawns: [] }, units.hero, {}, items)
    for (const it of room.items) run(w, 600, [{ type: 'move', to: it }])
    expect(w.hero.belt.filter(Boolean)).toHaveLength(2) // the spare dagger and the armour that was not worn
    run(w, 600, [{ type: 'open', chestId: w.chests.findIndex((c) => c.contents !== 'key') }])
    expect(w.hero.belt.every(Boolean)).toBe(true)
    // one more, lying under the hero, is not picked up
    const here = { x: Math.floor(w.hero.pos.x) + 0.5, y: Math.floor(w.hero.pos.y) + 0.5 }
    w.items.push({ ...here, item: makeItem({ base: 'dagger' }, items) })
    run(w, 10, [])
    expect(w.items).toHaveLength(1)
  })

  it('has a loot chest near the start holding a Fine chain shirt, in the same room as a key chest', () => {
    const loot = room.chests.filter((c) => c.contents !== 'key')
    expect(loot).toHaveLength(1)
    const shirt = makeItem(loot[0].contents as ItemSpec, items)
    expect([shirt.name, shirt.rarity]).toEqual(['Sturdy Chain shirt', 'fine'])
    const near = (c: { x: number; y: number }) => Math.abs(c.x - room.heroSpawn.x) < 7 && Math.abs(c.y - room.heroSpawn.y) < 4
    expect(near(loot[0])).toBe(true)
    expect(room.chests.some((c) => c.contents === 'key' && near(c))).toBe(true)
  })

  it('is winnable through its chests: open each one, then walk to the exit', () => {
    const w = createWorld({ ...room, monsterSpawns: [] }, units.hero, {}, items)
    for (let id = 0; id < w.chests.length; id++) {
      run(w, 600, [{ type: 'open', chestId: id }])
      expect(w.chests[id].open, `chest ${id}`).toBe(true)
    }
    expect(keysHeld(w)).toBe(3)
    expect([w.hero.armour, ...w.hero.belt].map((i) => i?.name)).toContain('Sturdy Chain shirt')
    run(w, 600, [{ type: 'move', to: room.exit! }])
    expect(w.status).toBe('won')
  })
})
