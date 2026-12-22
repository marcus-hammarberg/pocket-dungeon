import type { Item, ItemStats, World } from '../sim/types'
import { atExit, beltFullHere, keysHeld, keysTotal, maxHp } from '../sim/world'

/** The status line shown top-left. Held keys show as icons under the text lines, not here. */
export function hudText(w: World, seed: number): string {
  const keys = `${keysHeld(w)}/${keysTotal(w)}`
  const locked = w.status === 'playing' && atExit(w) && keysHeld(w) < keysTotal(w) ? ` · Exit locked: ${keys} keys` : ''
  const full = beltFullHere(w) ? ' · Belt full' : ''
  return `Seed ${seed} · HP ${Math.ceil(Math.max(0, w.hero.hp))} / ${maxHp(w.hero)}${locked}${full}`
}

/** The weapon line under it, tinted by rarity in the renderer: name and effective numbers. */
export function weaponText(w: World): string {
  const { damage, attackCooldown } = w.hero.stats
  return itemText(w.hero.weapon ?? { kind: 'weapon', name: 'Bare hands', damage, attackCooldown })
}

/** The armour line, tinted the same way. */
export function armourText(w: World): string {
  return w.hero.armour ? itemText(w.hero.armour) : 'No armour'
}

/** An item's name and numbers, as the HUD and the belt screen show them. */
export function itemText(item: Item | (ItemStats & { kind: 'weapon' })): string {
  if (item.kind === 'weapon') return `${item.name} · ${item.damage} dmg / ${item.attackCooldown} s`
  return `${item.name} · ${item.armour}% armour${item.maxHp ? ` · +${item.maxHp} HP` : ''}`
}
