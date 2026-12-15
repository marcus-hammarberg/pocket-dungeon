export interface Vec {
  x: number
  y: number
}

/** Player input, applied at the start of the next tick. */
export type Command =
  | { type: 'move'; to: Vec }
  | { type: 'attack'; targetId: number }

export type Order = Command | { type: 'idle' }

export interface Room {
  width: number
  height: number
  /** Row-major, `width * height` entries. */
  walls: boolean[]
  heroSpawn: Vec
  monsterSpawns: Vec[]
}

export interface UnitStats {
  maxHp: number
  /** Tiles per second. */
  speed: number
  damage: number
  /** Centre-to-centre distance in tiles. */
  attackRange: number
  /** Seconds between attacks. */
  attackCooldown: number
  /** Collision radius in tiles. */
  radius: number
  /** Monsters only: start chasing the hero within this many tiles. */
  aggroRange?: number
}

export interface Unit {
  id: number
  pos: Vec
  hp: number
  stats: UnitStats
  /** Ticks until the unit may attack again. */
  cooldown: number
  order: Order
}

export interface World {
  tick: number
  room: Room
  hero: Unit
  monsters: Unit[]
  status: 'playing' | 'dead'
}
