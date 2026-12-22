import type { Command, UnitStats, World } from './types'
import { step } from './world'

export const HERO: UnitStats = { maxHp: 100, speed: 4, damage: 10, attackRange: 1, attackCooldown: 0.5, radius: 0.3, lightRadius: 6, beltSlots: 8 }
export const GRUNT: UnitStats = { maxHp: 30, speed: 2, damage: 5, attackRange: 0.9, attackCooldown: 1, radius: 0.3, aggroRange: 3 }

/** Runs `ticks` ticks, sending `commands` on the first one. */
export function run(world: World, ticks: number, commands: Command[] = []): void {
  step(world, commands)
  for (let i = 1; i < ticks; i++) step(world, [])
}

/** A weapon that clearly beats HERO's bare hands (10 damage per 0.5 s), and kills GRUNT in one hit. */
export const SWORD = { name: 'Sword', damage: 30, attackCooldown: 0.5 }
