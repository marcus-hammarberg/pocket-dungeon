import type { ArmourStats, Item, ItemSpec, ItemStats, Mod, Rarity } from './types'

/** A modifier in items.json. `value` is rolled in [min, max]: whole points, or whole percents. */
export interface ModifierDef {
  slot: string
  /** Its word in the name: "Honed" before the base, "of Wasps" after it. */
  word: string
  /** What it changes; also decides which kind of item it goes on (see EFFECTS). */
  effect: string
  min: number
  max: number
  weight: number
}

/** What items.json holds that makeItem needs. */
export interface ItemContent {
  weapons: Record<string, ItemStats>
  armours?: Record<string, ArmourStats>
  modifiers?: Record<string, ModifierDef>
}

/**
 * Effects per item kind. Weapon: "damage" adds points, "damagePercent" scales damage, "speedPercent" shortens the
 * attack cooldown. Armour: "armour" adds percent, "maxHp" adds hit points to the wearer.
 */
export const EFFECTS = { weapon: ['damage', 'damagePercent', 'speedPercent'], armour: ['armour', 'maxHp'] }
/** Rarity follows from how many modifiers an item has. */
export const RARITIES: Rarity[] = ['plain', 'fine', 'rare']

/** Damage per second, the measure of "better" for weapons. */
export function dps(s: { damage: number; attackCooldown: number }): number {
  return s.damage / s.attackCooldown
}

/**
 * Builds the item a spec describes: its kind, name, rarity and effective numbers, worked out once here so the sim
 * only reads them. Weapons: flat damage first, then percent damage, then attack speed.
 */
export function makeItem(spec: ItemSpec, content: ItemContent): Item {
  const weapon = content.weapons[spec.base]
  const armour = content.armours?.[spec.base]
  if (!weapon && !armour) throw new Error(`No stats for item '${spec.base}'`)
  const kind = weapon ? 'weapon' : 'armour'
  const prefix = modifier(content, spec.prefix, 'prefix', kind)
  const suffix = modifier(content, spec.suffix, 'suffix', kind)
  const mods = [prefix, suffix].flatMap((m) => m ?? [])
  const total = (effect: string) => mods.reduce((sum, m) => sum + (m.def.effect === effect ? m.value : 0), 0)
  const built = {
    spec,
    rarity: RARITIES[mods.length],
    name: [prefix?.def.word, (weapon ?? armour)!.name, suffix?.def.word].filter(Boolean).join(' '),
  }
  if (weapon) {
    return {
      ...built,
      kind: 'weapon',
      damage: Math.round((weapon.damage + total('damage')) * (1 + total('damagePercent') / 100)),
      attackCooldown: Math.round(weapon.attackCooldown * (1 - total('speedPercent') / 100) * 100) / 100,
    }
  }
  return { ...built, kind: 'armour', armour: armour!.armour + total('armour'), maxHp: total('maxHp') }
}

function modifier(content: ItemContent, mod: Mod | undefined, slot: string, kind: keyof typeof EFFECTS) {
  if (!mod) return undefined
  const def = content.modifiers?.[mod.id]
  if (!def || def.slot !== slot || !EFFECTS[kind].includes(def.effect)) throw new Error(`'${mod.id}' is not a known ${kind} ${slot}`)
  return { def, value: mod.value }
}
