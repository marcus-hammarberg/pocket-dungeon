export interface Vec {
  x: number
  y: number
}

/** Player input, applied at the start of the next tick. */
export type Command =
  | { type: 'move'; to: Vec }
  | { type: 'attack'; targetId: number }

export type Order = Command | { type: 'idle' }

/** Where a monster starts and what it is: a key of the monster stats passed to createWorld. */
export interface MonsterSpawn extends Vec {
  kind: string
  /** Item id it drops on death, rolled when the dungeon is made. */
  drop?: string
}

/** A weapon's numbers (items.json). Equipped, they replace the hero's bare-hands damage and attackCooldown. */
export interface ItemStats {
  name: string
  damage: number
  /** Seconds between attacks. */
  attackCooldown: number
}

/** An item lying on the floor, by content id. */
export interface FloorItem extends Vec {
  item: string
}

/** Furniture on one tile. It blocks the tile: `walls` is true there too. */
export interface Prop {
  x: number
  y: number
  /** Content id, e.g. "barrel", "tableRound", "chair". */
  kind: string
  /** Quarter turns: 0 +x, 1 +y, 2 -x, 3 -y. A chair is turned toward its table. */
  turn: 0 | 1 | 2 | 3
}

/** The whole tile map a run plays on: hand-made (parseRoom) or generated (generateDungeon). */
export interface Room {
  width: number
  height: number
  /** Row-major, `width * height` entries: true where nothing can walk (walls and props). */
  walls: boolean[]
  props: Prop[]
  heroSpawn: Vec
  monsterSpawns: MonsterSpawn[]
  /** Tile centres of the keys. Holding all of them opens the exit. */
  keys: Vec[]
  /** Tile centre of the exit; null in hand-made test rooms without one. */
  exit: Vec | null
  /** Items lying on the floor at the start. */
  items: FloorItem[]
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
  /** Hero only: torch radius in tiles. */
  lightRadius?: number
  /** HP regained per second. */
  regen?: number
  /** Monsters only: chance in [0, 1] to carry a drop. */
  dropChance?: number
}

export interface Unit {
  id: number
  /** "hero", or the monster's kind, e.g. "skeleton". The renderer picks the sprite by it. */
  kind: string
  pos: Vec
  hp: number
  stats: UnitStats
  /** Ticks until the unit may attack again. */
  cooldown: number
  order: Order
  /** Waypoints still to walk, from findPath. */
  path: Vec[]
  /** Ticks until a chasing unit plans its path again. */
  repathIn: number
  /** Monsters only: item id dropped on death. */
  drop?: string
  /** Hero only: the equipped weapon, or null for bare hands. */
  weapon: (ItemStats & { id: string }) | null
}

export interface World {
  tick: number
  room: Room
  hero: Unit
  monsters: Unit[]
  /** Row-major like `room.walls`: true once the hero's torch has lit the tile. */
  explored: boolean[]
  /** Keys still lying in the dungeon. The hero holds the rest of `room.keys`. */
  keys: Vec[]
  /** Weapons lying on the floor. */
  items: FloorItem[]
  /** Every item id the run knows (items.json), to look up what lies on the floor. */
  itemStats: Record<string, ItemStats>
  status: 'playing' | 'dead' | 'won'
}
