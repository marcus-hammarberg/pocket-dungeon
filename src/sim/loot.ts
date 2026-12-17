import { weighted } from './generate'
import { createRng } from './rng'
import { dps } from './world'
import type { ItemStats, Room, UnitStats } from './types'

/** Its own random stream, so loot-table edits never shift the map, and map edits only reshuffle loot. */
const LOOT_SALT = 0x10075a17

export type LootTable = Record<string, ItemStats & { weight: number }>

/**
 * Decides, at generation, what each monster drops (sets `drop` on its spawn), so a seed gives the same loot
 * whatever order monsters die in. Guarantees at least one weapon better than bare hands, when there are monsters.
 */
export function rollDrops(room: Room, seed: number, hero: UnitStats, monsters: Record<string, UnitStats>, items: LootTable): void {
  const rng = createRng(seed ^ LOOT_SALT)
  const weights = Object.fromEntries(Object.entries(items).map(([id, i]) => [id, i.weight]))
  for (const spawn of room.monsterSpawns) {
    if (rng.next() < (monsters[spawn.kind]?.dropChance ?? 0)) spawn.drop = weighted(rng, weights)
  }
  const upgrades = Object.fromEntries(Object.entries(weights).filter(([id]) => dps(items[id]) > dps(hero)))
  const hasUpgrade = room.monsterSpawns.some((m) => m.drop && m.drop in upgrades)
  if (hasUpgrade || room.monsterSpawns.length === 0 || Object.keys(upgrades).length === 0) return
  room.monsterSpawns[rng.int(0, room.monsterSpawns.length - 1)].drop = weighted(rng, upgrades)
}
