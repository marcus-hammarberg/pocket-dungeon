import type { Item, ItemSpec, ItemStats, Mod, Rarity } from './types'

/** A modifier in items.json. `value` is rolled in [min, max]: whole damage points, or whole percents. */
export interface ModifierDef {
  slot: string
  /** Its word in the name: "Honed" before the base, "of Wasps" after it. */
  word: string
  /** "damage" adds points; "damagePercent" scales damage; "speedPercent" shortens the attack cooldown. */
  effect: string
  min: number
  max: number
  weight: number
}

/** What items.json holds that makeItem needs. */
export interface ItemContent {
  weapons: Record<string, ItemStats>
  modifiers?: Record<string, ModifierDef>
}

const EFFECTS = ['damage', 'damagePercent', 'speedPercent']
/** Rarity follows from how many modifiers an item has. */
export const RARITIES: Rarity[] = ['plain', 'fine', 'rare']

/** Damage per second, the measure of "better". */
export function dps(s: { damage: number; attackCooldown: number }): number {
  return s.damage / s.attackCooldown
}

/**
 * Builds the item a spec describes: its name, rarity and effective numbers, worked out once here so combat
 * only reads `damage` and `attackCooldown`. Flat damage first, then percent damage, then attack speed.
 */
export function makeItem(spec: ItemSpec, content: ItemContent): Item {
  const base = content.weapons[spec.base]
  if (!base) throw new Error(`No stats for item '${spec.base}'`)
  const prefix = modifier(content, spec.prefix, 'prefix')
  const suffix = modifier(content, spec.suffix, 'suffix')
  const mods = [prefix, suffix].flatMap((m) => m ?? [])
  const total = (effect: string) => mods.reduce((sum, m) => sum + (m.def.effect === effect ? m.value : 0), 0)
  return {
    spec,
    rarity: RARITIES[mods.length],
    name: [prefix?.def.word, base.name, suffix?.def.word].filter(Boolean).join(' '),
    damage: Math.round((base.damage + total('damage')) * (1 + total('damagePercent') / 100)),
    attackCooldown: Math.round(base.attackCooldown * (1 - total('speedPercent') / 100) * 100) / 100,
  }
}

function modifier(content: ItemContent, mod: Mod | undefined, slot: string): { def: ModifierDef; value: number } | undefined {
  if (!mod) return undefined
  const def = content.modifiers?.[mod.id]
  if (!def || def.slot !== slot || !EFFECTS.includes(def.effect)) throw new Error(`'${mod.id}' is not a known ${slot}`)
  return { def, value: mod.value }
}
