export interface Vec {
  x: number
  y: number
}

/** Player input, applied at the start of the next tick. */
export type Command =
  | { type: 'move'; to: Vec }
  | { type: 'attack'; targetId: number }
  /** Swap the item in that belt slot with the one worn in its slot. */
  | { type: 'equip'; slot: number }
  /** Put the item in that belt slot on the floor under the hero. */
  | { type: 'drop'; slot: number }
  /** Walk up to that chest (an index into `world.chests`) and open it with one swing. */
  | { type: 'open'; chestId: number }

export type Order = Extract<Command, { type: 'move' | 'attack' | 'open' }> | { type: 'idle' }

/** Where a monster starts and what it is: a key of the monster stats passed to createWorld. */
export interface MonsterSpawn extends Vec {
  kind: string
  /** What it drops on death, rolled when the dungeon is made. */
  drop?: ItemSpec
}

/** A weapon's numbers (items.json). Equipped, they replace the hero's bare-hands damage and attackCooldown. */
export interface ItemStats {
  name: string
  damage: number
  /** Seconds between attacks. */
  attackCooldown: number
}

/** One rolled modifier: a key of items.json `modifiers` and its rolled value. */
export interface Mod {
  id: string
  value: number
}

/** A rolled item as data: a base (a key of items.json `weapons` or `armours`) and up to one prefix and one suffix. */
export interface ItemSpec {
  base: string
  prefix?: Mod
  suffix?: Mod
}

/** Derived from the modifier count, never stored apart: 0 plain, 1 fine, 2 rare. */
export type Rarity = 'plain' | 'fine' | 'rare'

/** A base armour (items.json `armours`). */
export interface ArmourStats {
  name: string
  /** Percent taken off every hit (capped in combat). */
  armour: number
}

interface BuiltItem {
  spec: ItemSpec
  rarity: Rarity
  name: string
}

/** A built weapon (makeItem): its effective numbers, modifiers included. */
export interface WeaponItem extends BuiltItem, ItemStats {
  kind: 'weapon'
}

/** A built armour (makeItem): armour percent and the max HP its modifiers add. */
export interface ArmourItem extends BuiltItem {
  kind: 'armour'
  armour: number
  maxHp: number
}

export type Item = WeaponItem | ArmourItem

/** An item lying on the floor at the start, as a spec (hand-made or generated). */
export interface RoomItem extends Vec {
  item: ItemSpec
}

/** An item lying on the floor during play. */
export interface FloorItem extends Vec {
  item: Item
  /** Dropped by the hero from the belt: not picked up again until they have left its tile. */
  wait?: true
}

/** Quarter turns: 0 +x, 1 +y, 2 -x, 3 -y. */
export type Turn = 0 | 1 | 2 | 3

/** Furniture on one tile. It blocks the tile: `walls` is true there too. */
export interface Prop {
  x: number
  y: number
  /** Content id, e.g. "barrel", "tableRound", "chair". */
  kind: string
  /** A chair is turned toward its table. */
  turn: Turn
}

/** A chest at the start: on a floor tile against a wall, blocking it (`walls` is true there). */
export interface RoomChest {
  x: number
  y: number
  /** The way it faces, into the room (chestFacing). The tile in front is floor, kept clear: the hero opens it from there. */
  facing: Turn
  /** A key, or an item. Generated loot chests get theirs from rollDrops. */
  contents?: 'key' | ItemSpec
}

/** A chest during play. It blocks its tile, open or not; an open chest is empty and no target. */
export interface Chest {
  x: number
  y: number
  facing: Turn
  /** What it held; given up when opened. */
  contents: 'key' | Item
  open: boolean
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
  /** Tile centres of keys lying on the floor (hand-made test rooms). Holding every key, these and those in chests, opens the exit. */
  keys: Vec[]
  chests: RoomChest[]
  /** Tile centre of the exit; null in hand-made test rooms without one. */
  exit: Vec | null
  /** Items lying on the floor at the start. */
  items: RoomItem[]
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
  /** Hero only: how many slots the belt has. */
  beltSlots?: number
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
  /** Monsters only: the item dropped on death. */
  drop?: Item
  /** Hero only: the equipped weapon, or null for bare hands. */
  weapon: WeaponItem | null
  /** Hero only: the worn armour, or null. */
  armour: ArmourItem | null
  /** Hero only: `beltSlots` slots, null where empty. Empty for monsters. */
  belt: (Item | null)[]
}

export interface World {
  tick: number
  room: Room
  hero: Unit
  monsters: Unit[]
  /** Row-major like `room.walls`: true once the hero's torch has lit the tile. */
  explored: boolean[]
  /** Keys lying on the floor. Keys still in closed chests are not here (keysHeld). */
  keys: Vec[]
  /** Same order as `room.chests`: a chest's id is its index. */
  chests: Chest[]
  /** Weapons lying on the floor. */
  items: FloorItem[]
  status: 'playing' | 'dead' | 'won'
}
