import { distance, moveToward } from './movement'
import { parseRoom } from './room'
import type { Command, Room, Unit, UnitStats, Vec, World } from './types'

export const TICKS_PER_SECOND = 60
const TICK_DT = 1 / TICKS_PER_SECOND
/** Extra tiles around a monster that still count as clicking it (fingers are fat). */
const CLICK_SLOP = 0.2

export function createWorld(roomLines: string[], heroStats: UnitStats, monsterStats: UnitStats): World {
  const room = parseRoom(roomLines)
  let nextId = 1
  const spawn = (pos: Vec, stats: UnitStats): Unit => ({
    id: nextId++,
    pos: { ...pos },
    hp: stats.maxHp,
    stats,
    cooldown: 0,
    order: { type: 'idle' },
  })
  return {
    tick: 0,
    room,
    hero: spawn(room.heroSpawn, heroStats),
    monsters: room.monsterSpawns.map((p) => spawn(p, monsterStats)),
    status: 'playing',
  }
}

export function unitAt(world: World, p: Vec): Unit | undefined {
  return world.monsters.find((m) => distance(m.pos, p) <= m.stats.radius + CLICK_SLOP)
}

/** Advances the world one fixed tick. The latest command replaces the hero's order. */
export function step(world: World, commands: Command[]): void {
  if (world.status !== 'playing') return
  for (const c of commands) world.hero.order = c

  actHero(world)
  for (const m of world.monsters) actMonster(world, m)

  world.monsters = world.monsters.filter((m) => m.hp > 0)
  if (world.hero.hp <= 0) world.status = 'dead'
  for (const u of [world.hero, ...world.monsters]) u.cooldown = Math.max(0, u.cooldown - 1)
  world.tick++
}

/** Close the distance, then hit whenever the cooldown allows. */
function engage(attacker: Unit, target: Unit, room: Room): void {
  if (distance(attacker.pos, target.pos) > attacker.stats.attackRange) {
    moveToward(attacker, target.pos, room, TICK_DT)
  } else if (attacker.cooldown === 0) {
    target.hp -= attacker.stats.damage
    attacker.cooldown = Math.round(attacker.stats.attackCooldown * TICKS_PER_SECOND)
  }
}

function actHero(world: World): void {
  const hero = world.hero
  const order = hero.order
  if (order.type === 'move') {
    if (moveToward(hero, order.to, world.room, TICK_DT)) hero.order = { type: 'idle' }
  } else if (order.type === 'attack') {
    const target = world.monsters.find((m) => m.id === order.targetId && m.hp > 0)
    if (target) engage(hero, target, world.room)
    else hero.order = { type: 'idle' }
  }
}

function actMonster(world: World, monster: Unit): void {
  if (monster.hp <= 0) return
  if (distance(monster.pos, world.hero.pos) <= (monster.stats.aggroRange ?? 0)) {
    engage(monster, world.hero, world.room)
  }
}
