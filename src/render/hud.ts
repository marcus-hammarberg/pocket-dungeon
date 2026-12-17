import type { World } from '../sim/types'
import { atExit, keysHeld } from '../sim/world'

/** The status line shown top-left. */
export function hudText(w: World, seed: number): string {
  const keys = `${keysHeld(w)}/${w.room.keys.length}`
  const locked = w.status === 'playing' && atExit(w) && w.keys.length > 0 ? ` · Exit locked: ${keys} keys` : ''
  const { name, damage, attackCooldown } = w.hero.weapon ?? { name: 'Bare hands', ...w.hero.stats }
  const weapon = `${name} ${damage} dmg / ${attackCooldown} s`
  return `Seed ${seed} · HP ${Math.ceil(Math.max(0, w.hero.hp))} / ${w.hero.stats.maxHp} · ${weapon} · Keys ${keys}${locked}`
}
