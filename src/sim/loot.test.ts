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
    expect(drops.some((spec) => dps(makeItem(spec, items)) > dps(units.hero)), `seed ${seed}`).toBe(true)
    total += drops.length
  }
  expect(total / SEEDS.length).toBeGreaterThanOrEqual(2)
  expect(total / SEEDS.length).toBeLessThanOrEqual(4)
})

it('rolls every modifier value within its range, and all three rarities appear across seeds', () => {
  const rarities = new Set<string>()
  for (const seed of SEEDS) {
    for (const spec of droppedRoom(seed).monsterSpawns.flatMap((m) => m.drop ?? [])) {
      rarities.add(makeItem(spec, items).rarity) // also throws on a modifier in the wrong slot
      for (const mod of [spec.prefix, spec.suffix].flatMap((m) => m ?? [])) {
        const { min, max } = items.modifiers[mod.id as keyof typeof items.modifiers]
        expect(Number.isInteger(mod.value) && mod.value >= min && mod.value <= max, `seed ${seed} ${mod.id} ${mod.value}`).toBe(true)
      }
    }
  }
  expect([...rarities].sort()).toEqual(['fine', 'plain', 'rare'])
})

it('same seed, same drops; and drops do not change the map', () => {
  const plain = generateDungeon(7, dungeon).room
  const a = droppedRoom(7)
  expect(droppedRoom(7)).toEqual(a)
  expect(a.monsterSpawns.map(({ drop: _, ...m }) => m)).toEqual(plain.monsterSpawns)
})
