import { expect, it } from 'vitest'
import dungeon from '../content/dungeon.json'
import items from '../content/items.json'
import units from '../content/units.json'
import { generateDungeon } from './generate'
import { rollDrops } from './loot'

const SEEDS = Array.from({ length: 300 }, (_, i) => i + 1)
const dps = (s: { damage: number; attackCooldown: number }) => s.damage / s.attackCooldown

function droppedRoom(seed: number) {
  const { room } = generateDungeon(seed, dungeon)
  rollDrops(room, seed, units.hero, units.monsters, items)
  return room
}

it('every seed drops at least one weapon better than bare hands, about 2–4 per run on average', () => {
  let total = 0
  for (const seed of SEEDS) {
    const drops = droppedRoom(seed).monsterSpawns.flatMap((m) => m.drop ?? [])
    expect(drops.some((id) => dps(items[id as keyof typeof items]) > dps(units.hero)), `seed ${seed}`).toBe(true)
    total += drops.length
  }
  expect(total / SEEDS.length).toBeGreaterThanOrEqual(2)
  expect(total / SEEDS.length).toBeLessThanOrEqual(4)
})

it('same seed, same drops; and drops do not change the map', () => {
  const plain = generateDungeon(7, dungeon).room
  const a = droppedRoom(7)
  expect(droppedRoom(7)).toEqual(a)
  expect(a.monsterSpawns.map(({ drop: _, ...m }) => m)).toEqual(plain.monsterSpawns)
})
