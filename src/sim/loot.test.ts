import { expect, it } from 'vitest'
import dungeon from '../content/dungeon.json'
import items from '../content/items.json'
import units from '../content/units.json'
import { generateDungeon } from './generate'
import { dps, makeItem } from './item'
import { rollDrops } from './loot'

const SEEDS = Array.from({ length: 300 }, (_, i) => i + 1)

function droppedRoom(seed: number) {
  const { room } = generateDungeon(seed, dungeon)
  rollDrops(room, seed, units.hero, units.monsters, items)
  return room
}

it('every seed drops at least one weapon better than bare hands, about 2–4 per run on average', () => {
  let total = 0
  for (const seed of SEEDS) {
    const drops = droppedRoom(seed).monsterSpawns.flatMap((m) => m.drop ?? [])
    const weapons = drops.map((spec) => makeItem(spec, items)).flatMap((i) => (i.kind === 'weapon' ? i : []))
    expect(weapons.some((w) => dps(w) > dps(units.hero)), `seed ${seed}`).toBe(true)
    total += drops.length
  }
  expect(total / SEEDS.length).toBeGreaterThanOrEqual(2)
  expect(total / SEEDS.length).toBeLessThanOrEqual(4)
})

it('rolls every modifier value within its range, and every rarity and kind appears across seeds', () => {
  const rarities = new Set<string>()
  const kinds = new Set<string>()
  for (const seed of SEEDS) {
    for (const spec of droppedRoom(seed).monsterSpawns.flatMap((m) => m.drop ?? [])) {
      const item = makeItem(spec, items) // throws on a modifier in the wrong slot or on the wrong kind
      rarities.add(item.rarity)
      kinds.add(item.kind)
      for (const mod of [spec.prefix, spec.suffix].flatMap((m) => m ?? [])) {
        const { min, max } = items.modifiers[mod.id as keyof typeof items.modifiers]
        expect(Number.isInteger(mod.value) && mod.value >= min && mod.value <= max, `seed ${seed} ${mod.id} ${mod.value}`).toBe(true)
      }
    }
  }
  expect([...rarities].sort()).toEqual(['fine', 'plain', 'rare'])
  expect([...kinds].sort()).toEqual(['armour', 'weapon'])
})

it('every loot chest holds an item, from its own stream: monster drops are the same with or without loot chests', () => {
  let chestItems = 0
  for (const seed of SEEDS) {
    const room = droppedRoom(seed)
    for (const c of room.chests) {
      expect(c.contents, `seed ${seed}`).toBeDefined()
      if (c.contents !== 'key') makeItem(c.contents!, items) // throws on a broken roll
      else chestItems--
    }
    chestItems += room.chests.length
    const without = generateDungeon(seed, { ...dungeon, chests: { loot: { min: 0, max: 0 } } }).room
    rollDrops(without, seed, units.hero, units.monsters, items)
    expect(without.chests.filter((c) => c.contents !== 'key'), `seed ${seed}`).toEqual([])
    expect(room.monsterSpawns, `seed ${seed}`).toEqual(without.monsterSpawns)
  }
  expect(chestItems).toBeGreaterThanOrEqual(2 * SEEDS.length)
})

it('same seed, same drops; and drops do not change the map', () => {
  const plain = generateDungeon(7, dungeon).room
  const a = droppedRoom(7)
  expect(droppedRoom(7)).toEqual(a)
  expect(a.monsterSpawns.map(({ drop: _, ...m }) => m)).toEqual(plain.monsterSpawns)
})
