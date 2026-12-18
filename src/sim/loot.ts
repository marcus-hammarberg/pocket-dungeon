import { weighted } from './generate'
import { dps, EFFECTS, RARITIES, type ItemContent, type ModifierDef } from './item'
import { createRng, type Rng } from './rng'
import type { ArmourStats, ItemSpec, ItemStats, Mod, Room, UnitStats } from './types'

/** Its own random stream, so loot-table edits never shift the map, and map edits only reshuffle loot. */
const LOOT_SALT = 0x10075a17
/** Chest loot has a stream of its own too, so adding chests kept every seed's monster drops. */
const CHEST_LOOT_SALT = 0xc4e57100

/** items.json: kind weights (`weapon`, `armour`), weighted bases of each kind, rarity weights (`plain`, `fine`, `rare`) and modifiers. */
export interface LootTable extends ItemContent {
  kinds: Record<string, number>
  weapons: Record<string, ItemStats & { weight: number }>
  armours: Record<string, ArmourStats & { weight: number }>
  rarities: Record<string, number>
  modifiers: Record<string, ModifierDef>
}

/**
 * Decides, at generation, what each monster drops (sets `drop` on its spawn), so a seed gives the same loot
 * whatever order monsters die in. Guarantees at least one weapon better than bare hands, when there are monsters.
 * Fills every empty chest with an item, rolled the same way: a loot chest is never empty.
 */
export function rollDrops(room: Room, seed: number, hero: UnitStats, monsters: Record<string, UnitStats>, items: LootTable): void {
  const chestRng = createRng(seed ^ CHEST_LOOT_SALT)
  for (const chest of room.chests) chest.contents ??= rollItem(chestRng, items)
  const rng = createRng(seed ^ LOOT_SALT)
  for (const spawn of room.monsterSpawns) {
    if (rng.next() < (monsters[spawn.kind]?.dropChance ?? 0)) spawn.drop = rollItem(rng, items)
  }
  // Modifiers only ever add, so a base that beats bare hands is an upgrade whatever it rolls.
  const upgrades = Object.fromEntries(Object.entries(items.weapons).filter(([, w]) => dps(w) > dps(hero)))
  const hasUpgrade = room.monsterSpawns.some((m) => m.drop && m.drop.base in upgrades)
  if (hasUpgrade || room.monsterSpawns.length === 0 || Object.keys(upgrades).length === 0) return
  room.monsterSpawns[rng.int(0, room.monsterSpawns.length - 1)].drop = rollItem(rng, { ...items, kinds: { weapon: 1 }, weapons: upgrades })
}

/**
 * A kind by weight, a base of that kind by weight, then a rarity by weight: Fine gets one modifier of either slot,
 * Rare a prefix and a suffix; only modifiers whose effect fits the kind.
 */
function rollItem(rng: Rng, items: LootTable): ItemSpec {
  const kind = weighted(rng, items.kinds)
  if (kind !== 'weapon' && kind !== 'armour') throw new Error(`Unknown item kind '${kind}'`)
  const bases = kind === 'weapon' ? items.weapons : items.armours
  const base = weighted(rng, Object.fromEntries(Object.entries(bases).map(([id, b]) => [id, b.weight])))
  const rarity = weighted(rng, items.rarities)
  const mods = (RARITIES as string[]).indexOf(rarity)
  if (mods < 0) throw new Error(`Unknown rarity '${rarity}'`)
  const roll = (slot?: string): [string, Mod] => {
    const pool = Object.entries(items.modifiers).filter(([, m]) => EFFECTS[kind].includes(m.effect) && (!slot || m.slot === slot))
    const id = weighted(rng, Object.fromEntries(pool.map(([id, m]) => [id, m.weight])))
    const def = items.modifiers[id]
    return [def.slot, { id, value: rng.int(def.min, def.max) }]
  }
  if (mods === 0) return { base }
  if (mods === 1) {
    const [slot, mod] = roll()
    return { base, [slot]: mod }
  }
  return { base, prefix: roll('prefix')[1], suffix: roll('suffix')[1] }
}
