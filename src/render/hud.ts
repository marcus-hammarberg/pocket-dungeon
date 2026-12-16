import type { World } from '../sim/types'
import { atExit, keysHeld } from '../sim/world'

/** The status line shown top-left, shared by both renderers. */
export function hudText(w: World, seed: number): string {
  const keys = `${keysHeld(w)}/${w.room.keys.length}`
  const locked = w.status === 'playing' && atExit(w) && w.keys.length > 0 ? ` · Exit locked: ${keys} keys` : ''
  return `Seed ${seed} · HP ${Math.ceil(Math.max(0, w.hero.hp))} / ${w.hero.stats.maxHp} · Keys ${keys}${locked}`
}
