import type { Item, ItemStats, World } from '../sim/types'
import { atExit, beltFullHere, keysHeld, keysTotal } from '../sim/world'

/** The player stands on the exit with keys missing: the belt says so and flashes its empty hooks. */
export function exitLocked(w: World): boolean {
  return w.status === 'playing' && atExit(w) && keysHeld(w) < keysTotal(w)
}

/** The short message above the belt, or null. */
export function beltMessage(w: World): string | null {
  if (exitLocked(w)) return `Exit locked: ${keysHeld(w)}/${keysTotal(w)} keys`
  return beltFullHere(w) ? 'Belt full' : null
}

/** The weapon line for the belt screen: name and effective numbers. */
export function weaponText(w: World): string {
  const { damage, attackCooldown } = w.hero.stats
  return itemText(w.hero.weapon ?? { kind: 'weapon', name: 'Bare hands', damage, attackCooldown })
}

/** The armour line, same. */
export function armourText(w: World): string {
  return w.hero.armour ? itemText(w.hero.armour) : 'No armour'
}

/** An item's name and numbers, as the belt screen shows them. */
export function itemText(item: Item | (ItemStats & { kind: 'weapon' })): string {
  if (item.kind === 'weapon') return `${item.name} · ${item.damage} dmg / ${item.attackCooldown} s`
  return `${item.name} · ${item.armour}% armour${item.maxHp ? ` · +${item.maxHp} HP` : ''}`
}

/**
 * How broken the belt looks for the hero's HP: 0 intact (100-81%), 1 scuffed (80-61), 2 cracked (60-41),
 * 3 torn (40-21), 4 hanging by a thread (20-1; 0 or less too: the hero is dead, the belt has snapped).
 * `maxHp` is the effective one (armour can raise it).
 */
export function beltStage(hp: number, maxHp: number): 0 | 1 | 2 | 3 | 4 {
  const f = hp / maxHp
  return f > 0.8 ? 0 : f > 0.6 ? 1 : f > 0.4 ? 2 : f > 0.2 ? 3 : 4
}
