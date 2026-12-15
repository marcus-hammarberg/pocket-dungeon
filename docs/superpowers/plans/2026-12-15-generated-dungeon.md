# Generated Dungeon (Milestone 2) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every run is a seeded 80×60 room-and-corridor dungeon full of weak grunts that swarm the hero. The hero and monsters walk around walls with A\*, and a torch reveals the map while explored tiles stay dimly remembered.

**Architecture:** Three new pure modules in `src/sim/`: `rng.ts` (seeded random numbers), `generate.ts` (dungeon layout, spawns) and `path.ts` (A\*). `world.ts` swaps straight-line movement for path following and tracks explored tiles. The renderer gains a camera that follows the hero and draws fog. `main.ts` reads the seed from `?seed=`.

**Tech Stack:** TypeScript, PixiJS v8, Vitest. No new dependencies.

## Decisions (agreed with the author on 2026-12-15)

| Topic | Decision |
| --- | --- |
| Map size | 80×60 to start. Width, height and room count are settings in `src/content/dungeon.json`, so bigger maps are a data edit plus a re-run of the connectivity test |
| Generator | Random non-overlapping rooms (1-tile wall between them), joined in order by L-shaped corridors. Connected by construction, and verified by a test over 300 seeds |
| Monsters | Hordes of weak grunts: 2–5 per room (about 50 per dungeon), never in the start room, dying in 2 hits (20 HP vs 10 damage). The count is a setting (`monstersPerRoom`) so a difficulty choice can drive it later. 1-hit and 3-hit monsters come with the other types in milestone 5 |
| Swarming | Monsters push each other apart, so a swarm forms a ring around the hero instead of stacking on one spot. Monsters never push the hero |
| Survival | The hero regenerates HP slowly (`regen`, 2 HP/s in `units.json`), so you can back off and push again before potions exist. Grunts hit for 2 |
| Fog | Never-seen tiles are black. Seen tiles stay dimmed. Inside the torch radius (6 tiles) tiles are bright and monsters are visible. No line of sight yet |
| Seed | `?seed=` in the URL. Without one, a random seed is picked and written into the URL. The HUD shows it |
| Camera | Follows the hero, about 15 tiles across the shorter screen side, clamped to the map edges |

Decided in the plan (push back if wrong): 8-direction A\* that never cuts wall corners. Chasers re-plan every 15 ticks (0.25 s). A monster gives up if the walk to the hero is more than 2× its aggro range. Clicks on walls are ignored. Explored tiles are simulation state, so a replay reproduces them. You can't click a monster you can't see.

**Deliberately skipped:** line of sight and a soft torch edge (milestone 5 polish). A minimap/Tab map (comes with the screens in the controls table). A binary heap for A\* (linear scan is fine at this size; see the `ponytail:` note). Hold-to-move (in the controls table, not this milestone). A difficulty menu.

---

## File structure

| File | Change |
| --- | --- |
| `src/sim/rng.ts` + `rng.test.ts` | New: mulberry32 seeded generator |
| `src/sim/generate.ts` + `generate.test.ts` | New: `generateDungeon(seed, options)` |
| `src/content/dungeon.json` | New: generator settings |
| `src/sim/path.ts` + `path.test.ts` | New: `findPath` (A\*) |
| `src/sim/types.ts` | `Unit.path`, `Unit.repathIn`, `UnitStats.lightRadius`, `UnitStats.regen`, `World.explored` |
| `src/sim/movement.ts` | Add `followPath` and `nudge` |
| `src/sim/world.ts` | `createWorld` takes a `Room`; path following, monster separation, regen, explored tiles, `isLit` |
| `src/sim/test-fixtures.ts`, `src/sim/world.test.ts` | Updated for the above |
| `src/render/renderer.ts` | Camera follow, fog, hidden monsters, seed in HUD |
| `src/main.ts` | Seed from URL, generated dungeon |
| `src/content/room.json` | Deleted: replaced by the generator (tests keep their own text rooms) |
| `src/content/units.json` | Hero gets `lightRadius` and `regen`; grunts get weaker |

Name note: the `Room` type is the *whole* tile map. The generator's rectangles are called `Rect`.

---

### Task 1: Seeded random numbers

**Files:**
- Create: `src/sim/rng.ts`
- Test: `src/sim/rng.test.ts`

- [ ] **Step 1: Write the failing test `src/sim/rng.test.ts`**

```ts
import { expect, it } from 'vitest'
import { createRng } from './rng'

it('same seed gives the same sequence, different seeds differ', () => {
  const draw = (seed: number) => {
    const rng = createRng(seed)
    return Array.from({ length: 10 }, () => rng.next())
  }
  expect(draw(42)).toEqual(draw(42))
  expect(draw(42)).not.toEqual(draw(43))
})

it('next() is in [0, 1) and int() covers its inclusive range', () => {
  const rng = createRng(7)
  const ints = new Set<number>()
  for (let i = 0; i < 1000; i++) {
    const n = rng.next()
    expect(n).toBeGreaterThanOrEqual(0)
    expect(n).toBeLessThan(1)
    ints.add(rng.int(3, 7))
  }
  expect([...ints].sort()).toEqual([3, 4, 5, 6, 7])
})
```

- [ ] **Step 2: Run to verify it fails**

Run: `npx vitest run src/sim/rng.test.ts`
Expected: FAIL, cannot resolve `./rng`.

- [ ] **Step 3: Write `src/sim/rng.ts`**

```ts
export interface Rng {
  /** A number in [0, 1). */
  next(): number
  /** An integer in [min, max], both inclusive. */
  int(min: number, max: number): number
}

/** Mulberry32: tiny, fast and good enough for games. Same seed, same sequence. */
export function createRng(seed: number): Rng {
  let a = seed >>> 0
  const next = (): number => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  return { next, int: (min, max) => min + Math.floor(next() * (max - min + 1)) }
}
```

- [ ] **Step 4: Run to verify it passes**

Run: `npx vitest run src/sim/rng.test.ts`
Expected: PASS (2 tests).

- [ ] **Step 5: Commit**

```bash
git add src/sim/rng.ts src/sim/rng.test.ts
git commit -m "feat(sim): seeded random number generator"
```

---

### Task 2: Dungeon generator

**Files:**
- Create: `src/content/dungeon.json`, `src/sim/generate.ts`
- Test: `src/sim/generate.test.ts`

- [ ] **Step 1: Write `src/content/dungeon.json`**

```json
{
  "width": 80,
  "height": 60,
  "maxRooms": 15,
  "roomSize": { "min": 5, "max": 11 },
  "monstersPerRoom": { "min": 2, "max": 5 }
}
```

- [ ] **Step 2: Write the failing test `src/sim/generate.test.ts`**

This tests the settings that actually ship, so a change to `dungeon.json` that breaks connectivity fails the build.

```ts
import { describe, expect, it } from 'vitest'
import dungeon from '../content/dungeon.json'
import { generateDungeon } from './generate'
import { isWall } from './room'
import type { Room, Vec } from './types'

/** Every tile reachable from `from` by 4-way steps over floor. */
function reachable(room: Room, from: Vec): Set<number> {
  const start = Math.floor(from.y) * room.width + Math.floor(from.x)
  const seen = new Set([start])
  const queue = [start]
  while (queue.length > 0) {
    const i = queue.pop()!
    const x = i % room.width
    const y = (i - x) / room.width
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const n = (y + dy) * room.width + (x + dx)
      if (!isWall(room, x + dx, y + dy) && !seen.has(n)) {
        seen.add(n)
        queue.push(n)
      }
    }
  }
  return seen
}

describe('generateDungeon', () => {
  it('same seed gives the same dungeon, different seeds differ', () => {
    expect(generateDungeon(1, dungeon)).toEqual(generateDungeon(1, dungeon))
    expect(generateDungeon(1, dungeon).room.walls).not.toEqual(generateDungeon(2, dungeon).room.walls)
  })

  it('every seed gives a connected, walled dungeon with sensible spawns', () => {
    for (let seed = 1; seed <= 300; seed++) {
      const { room, rooms } = generateDungeon(seed, dungeon)
      const at = `seed ${seed}`
      expect(rooms.length, at).toBeGreaterThanOrEqual(2)

      const reach = reachable(room, room.heroSpawn)
      const unreachable = room.walls.filter((wall, i) => !wall && !reach.has(i)).length
      expect(unreachable, at).toBe(0)

      for (let x = 0; x < room.width; x++) {
        expect(room.walls[x] && room.walls[(room.height - 1) * room.width + x], at).toBe(true)
      }
      for (let y = 0; y < room.height; y++) {
        expect(room.walls[y * room.width] && room.walls[y * room.width + room.width - 1], at).toBe(true)
      }

      const start = rooms[0]
      expect(room.monsterSpawns.length, at).toBeLessThanOrEqual((rooms.length - 1) * dungeon.monstersPerRoom.max)
      for (const m of room.monsterSpawns) {
        expect(isWall(room, m.x, m.y), at).toBe(false)
        const inStartRoom = m.x >= start.x && m.x < start.x + start.w && m.y >= start.y && m.y < start.y + start.h
        expect(inStartRoom, at).toBe(false)
      }
    }
  })

  it('rejects settings where rooms cannot fit', () => {
    expect(() => generateDungeon(1, { ...dungeon, width: 10, height: 10 })).toThrow(/roomSize/)
  })
})
```

- [ ] **Step 3: Run to verify it fails**

Run: `npx vitest run src/sim/generate.test.ts`
Expected: FAIL, cannot resolve `./generate`.

- [ ] **Step 4: Write `src/sim/generate.ts`**

```ts
import { createRng } from './rng'
import type { Room, Vec } from './types'

export interface Range {
  min: number
  max: number
}

export interface DungeonOptions {
  width: number
  height: number
  maxRooms: number
  roomSize: Range
  monstersPerRoom: Range
}

/** A rectangle of floor tiles; x, y is its top-left tile. */
export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

/** True if the rects overlap or touch: rooms keep at least one wall tile between them. */
function tooClose(a: Rect, b: Rect): boolean {
  return a.x - 1 < b.x + b.w && b.x - 1 < a.x + a.w && a.y - 1 < b.y + b.h && b.y - 1 < a.y + a.h
}

function centre(r: Rect): Vec {
  return { x: r.x + Math.floor(r.w / 2), y: r.y + Math.floor(r.h / 2) }
}

/**
 * Rooms and corridors: place random non-overlapping rooms, then join each room to the
 * previous one with an L-shaped corridor, so every room is reachable by construction.
 * The hero starts in the first room; monsters spawn in the others.
 */
export function generateDungeon(seed: number, o: DungeonOptions): { room: Room; rooms: Rect[] } {
  if (o.roomSize.min < 1 || o.roomSize.max > Math.min(o.width, o.height) - 2) {
    throw new Error(`roomSize ${o.roomSize.min}-${o.roomSize.max} does not fit a ${o.width}x${o.height} map`)
  }
  const rng = createRng(seed)
  const walls = new Array<boolean>(o.width * o.height).fill(true)
  const dig = (x: number, y: number) => {
    walls[y * o.width + x] = false
  }

  const rooms: Rect[] = []
  for (let attempt = 0; attempt < o.maxRooms * 10 && rooms.length < o.maxRooms; attempt++) {
    const w = rng.int(o.roomSize.min, o.roomSize.max)
    const h = rng.int(o.roomSize.min, o.roomSize.max)
    const r = { x: rng.int(1, o.width - w - 1), y: rng.int(1, o.height - h - 1), w, h }
    if (!rooms.some((other) => tooClose(r, other))) rooms.push(r)
  }
  if (rooms.length < 2) throw new Error(`Only ${rooms.length} room(s) fit; make the map bigger or rooms smaller`)

  for (const r of rooms) {
    for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) dig(x, y)
  }

  const digLine = (a: Vec, b: Vec) => {
    for (let y = Math.min(a.y, b.y); y <= Math.max(a.y, b.y); y++) {
      for (let x = Math.min(a.x, b.x); x <= Math.max(a.x, b.x); x++) dig(x, y)
    }
  }
  for (let i = 1; i < rooms.length; i++) {
    const a = centre(rooms[i - 1])
    const b = centre(rooms[i])
    const corner = rng.next() < 0.5 ? { x: b.x, y: a.y } : { x: a.x, y: b.y }
    digLine(a, corner)
    digLine(corner, b)
  }

  const monsterSpawns: Vec[] = []
  for (const r of rooms.slice(1)) {
    const count = Math.min(rng.int(o.monstersPerRoom.min, o.monstersPerRoom.max), r.w * r.h)
    const used = new Set<number>()
    while (used.size < count) {
      const x = rng.int(r.x, r.x + r.w - 1)
      const y = rng.int(r.y, r.y + r.h - 1)
      if (used.has(y * o.width + x)) continue
      used.add(y * o.width + x)
      monsterSpawns.push({ x: x + 0.5, y: y + 0.5 })
    }
  }

  const start = centre(rooms[0])
  return {
    room: { width: o.width, height: o.height, walls, heroSpawn: { x: start.x + 0.5, y: start.y + 0.5 }, monsterSpawns },
    rooms,
  }
}
```

- [ ] **Step 5: Run to verify it passes**

Run: `npx vitest run src/sim/generate.test.ts`
Expected: PASS (3 tests) in well under 2 s. If the connectivity test fails, print that seed's map as text (`#`/`.` rows) and find the cause before changing anything. A failing seed is exactly the bug this test exists to catch.

- [ ] **Step 6: Commit**

```bash
git add src/content/dungeon.json src/sim/generate.ts src/sim/generate.test.ts
git commit -m "feat(sim): seeded room-and-corridor dungeon generator"
```

---

### Task 3: A\* pathfinding

**Files:**
- Create: `src/sim/path.ts`
- Test: `src/sim/path.test.ts`

- [ ] **Step 1: Write the failing test `src/sim/path.test.ts`**

```ts
import { describe, expect, it } from 'vitest'
import { findPath } from './path'
import { isWall, parseRoom } from './room'

const OPEN = parseRoom(['#######', '#H....#', '#.....#', '#######'])
const PILLAR = parseRoom(['#######', '#.....#', '#H.#..#', '#..#..#', '#.....#', '#######'])

describe('findPath', () => {
  it('walks straight across open floor and ends exactly on the target', () => {
    const path = findPath(OPEN, { x: 1.5, y: 1.5 }, { x: 5.2, y: 1.7 })!
    expect(path).toHaveLength(4)
    expect(path.at(-1)).toEqual({ x: 5.2, y: 1.7 })
  })

  it('goes around a pillar', () => {
    const path = findPath(PILLAR, { x: 1.5, y: 2.5 }, { x: 5.5, y: 2.5 })!
    expect(path.at(-1)).toEqual({ x: 5.5, y: 2.5 })
    expect(path.every((p) => !isWall(PILLAR, p.x, p.y))).toBe(true)
  })

  it('never cuts a wall corner diagonally', () => {
    const room = parseRoom(['####', '#H##', '#..#', '####'])
    expect(findPath(room, { x: 1.5, y: 1.5 }, { x: 2.5, y: 2.5 })).toEqual([
      { x: 1.5, y: 2.5 },
      { x: 2.5, y: 2.5 },
    ])
  })

  it('returns null for a wall target or an unreachable target', () => {
    expect(findPath(OPEN, { x: 1.5, y: 1.5 }, { x: 0.5, y: 0.5 })).toBeNull()
    const split = parseRoom(['#####', '#H#.#', '#####'])
    expect(findPath(split, { x: 1.5, y: 1.5 }, { x: 3.5, y: 1.5 })).toBeNull()
  })

  it('gives up on paths longer than maxCost', () => {
    expect(findPath(OPEN, { x: 1.5, y: 1.5 }, { x: 5.5, y: 1.5 }, 3)).toBeNull()
    expect(findPath(OPEN, { x: 1.5, y: 1.5 }, { x: 5.5, y: 1.5 }, 4)).not.toBeNull()
  })
})
```

- [ ] **Step 2: Run to verify it fails**

Run: `npx vitest run src/sim/path.test.ts`
Expected: FAIL, cannot resolve `./path`.

- [ ] **Step 3: Write `src/sim/path.ts`**

```ts
import { isWall } from './room'
import type { Room, Vec } from './types'

/** dx, dy, cost: 4 straight steps, then 4 diagonals. */
const STEPS: [number, number, number][] = [
  [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
  [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2],
]

/** Octile distance: the true walking cost between two tiles on an open 8-direction grid. */
function octile(ax: number, ay: number, bx: number, by: number): number {
  const dx = Math.abs(ax - bx)
  const dy = Math.abs(ay - by)
  return Math.max(dx, dy) + (Math.SQRT2 - 1) * Math.min(dx, dy)
}

/**
 * A* over the tile grid, 8 directions, never cutting a wall corner.
 * Returns waypoints (tile centres, the last one exactly `to`), excluding the start tile.
 * Returns null when `to` is a wall or can't be reached within `maxCost` tiles of walking.
 * ponytail: the open list is a linear scan. Switch to a binary heap if maps grow past ~150x150.
 */
export function findPath(room: Room, from: Vec, to: Vec, maxCost = Infinity): Vec[] | null {
  if (isWall(room, to.x, to.y) || isWall(room, from.x, from.y)) return null
  const W = room.width
  const gx = Math.floor(to.x)
  const gy = Math.floor(to.y)
  const start = Math.floor(from.y) * W + Math.floor(from.x)
  const goal = gy * W + gx
  const cost = new Map<number, number>([[start, 0]])
  const cameFrom = new Map<number, number>()
  const score = (i: number) => cost.get(i)! + octile(i % W, Math.floor(i / W), gx, gy)
  const open = [start]

  while (open.length > 0) {
    let best = 0
    for (let k = 1; k < open.length; k++) if (score(open[k]) < score(open[best])) best = k
    const cur = open[best]
    open[best] = open[open.length - 1]
    open.pop()

    if (cur === goal) {
      const path: Vec[] = [{ ...to }]
      for (let i = cameFrom.get(cur); i !== undefined && i !== start; i = cameFrom.get(i)) {
        path.push({ x: (i % W) + 0.5, y: Math.floor(i / W) + 0.5 })
      }
      return path.reverse()
    }

    const cx = cur % W
    const cy = Math.floor(cur / W)
    for (const [dx, dy, stepCost] of STEPS) {
      const nx = cx + dx
      const ny = cy + dy
      if (isWall(room, nx, ny)) continue
      if (dx !== 0 && dy !== 0 && (isWall(room, cx + dx, cy) || isWall(room, cx, cy + dy))) continue
      const next = ny * W + nx
      const nextCost = cost.get(cur)! + stepCost
      if (nextCost > maxCost || nextCost >= (cost.get(next) ?? Infinity)) continue
      cost.set(next, nextCost)
      cameFrom.set(next, cur)
      if (!open.includes(next)) open.push(next)
    }
  }
  return null
}
```

- [ ] **Step 4: Run to verify it passes**

Run: `npx vitest run src/sim/path.test.ts`
Expected: PASS (5 tests).

- [ ] **Step 5: Commit**

```bash
git add src/sim/path.ts src/sim/path.test.ts
git commit -m "feat(sim): A* pathfinding without corner cutting"
```

---

### Task 4: Path following, torch and explored tiles in the simulation

**Files:**
- Modify: `src/sim/types.ts` (replace entirely), `src/sim/movement.ts` (append `followPath`), `src/sim/world.ts` (replace entirely), `src/sim/test-fixtures.ts`, `src/main.ts` (one line, to keep the build green)
- Test: `src/sim/world.test.ts` (replace entirely)

- [ ] **Step 1: Replace `src/sim/types.ts`**

```ts
export interface Vec {
  x: number
  y: number
}

/** Player input, applied at the start of the next tick. */
export type Command =
  | { type: 'move'; to: Vec }
  | { type: 'attack'; targetId: number }

export type Order = Command | { type: 'idle' }

/** The whole tile map a run plays on: hand-made (parseRoom) or generated (generateDungeon). */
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
  /** Hero only: torch radius in tiles. */
  lightRadius?: number
  /** HP regained per second. */
  regen?: number
}

export interface Unit {
  id: number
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
}

export interface World {
  tick: number
  room: Room
  hero: Unit
  monsters: Unit[]
  /** Row-major like `room.walls`: true once the hero's torch has lit the tile. */
  explored: boolean[]
  status: 'playing' | 'dead'
}
```

- [ ] **Step 2: Add `lightRadius` to the hero in `src/sim/test-fixtures.ts`**

Replace the `HERO` line with:
```ts
export const HERO: UnitStats = { maxHp: 100, speed: 4, damage: 10, attackRange: 1, attackCooldown: 0.5, radius: 0.3, lightRadius: 6 }
```

- [ ] **Step 3: Replace `src/sim/world.test.ts` (failing test)**

```ts
import { describe, expect, it } from 'vitest'
import { distance } from './movement'
import { parseRoom } from './room'
import { GRUNT, HERO, run } from './test-fixtures'
import { createWorld, isLit, step, unitAt } from './world'

const OPEN = parseRoom(['##########', '#H.......#', '#........#', '##########'])
const FAR_MONSTER = parseRoom(['##########', '#H...M...#', '##########']) // 4 tiles apart, outside aggro 3
const NEAR_MONSTER = parseRoom(['#########', '#H.M....#', '#########']) // 2 tiles apart, inside aggro 3
const PILLAR = ['#######', '#.....#', '#H.#..#', '#..#..#', '#.....#', '#######']
const WALL = '#'.repeat(30)
const LONG = parseRoom([WALL, '#H' + '.'.repeat(27) + '#', WALL])
const DARK_MONSTER = parseRoom([WALL, '#H' + '.'.repeat(18) + 'M' + '.'.repeat(8) + '#', WALL]) // monster 19 tiles away

describe('hero movement', () => {
  it('walks to a clicked floor point and goes idle', () => {
    const w = createWorld(OPEN, HERO, GRUNT)
    run(w, 180, [{ type: 'move', to: { x: 8.5, y: 2.5 } }])
    expect(w.hero.pos.x).toBeCloseTo(8.5)
    expect(w.hero.pos.y).toBeCloseTo(2.5)
    expect(w.hero.order.type).toBe('idle')
  })

  it('walks around a pillar instead of getting stuck', () => {
    const w = createWorld(parseRoom(PILLAR), HERO, GRUNT)
    run(w, 180, [{ type: 'move', to: { x: 5.5, y: 2.5 } }])
    expect(w.hero.pos.x).toBeCloseTo(5.5)
    expect(w.hero.pos.y).toBeCloseTo(2.5)
    expect(w.hero.order.type).toBe('idle')
  })

  it('ignores a click on a wall', () => {
    const w = createWorld(OPEN, HERO, GRUNT)
    run(w, 60, [{ type: 'move', to: { x: 0.5, y: 0.5 } }])
    expect(w.hero.pos).toEqual({ x: 1.5, y: 1.5 })
    expect(w.hero.order.type).toBe('idle')
  })
})

describe('monster AI and combat', () => {
  it('monster ignores a hero outside its aggro range', () => {
    const w = createWorld(FAR_MONSTER, HERO, GRUNT)
    run(w, 60)
    expect(w.monsters[0].pos).toEqual({ x: 5.5, y: 1.5 })
  })

  it('monster chases and hits a hero inside its aggro range', () => {
    const w = createWorld(NEAR_MONSTER, HERO, GRUNT)
    run(w, 120)
    expect(distance(w.monsters[0].pos, w.hero.pos)).toBeLessThanOrEqual(GRUNT.attackRange)
    expect(w.hero.hp).toBeLessThan(HERO.maxHp)
  })

  it('monster chases around a pillar', () => {
    const room = parseRoom(PILLAR.map((row, y) => (y === 2 ? '#H.#.M#' : row)))
    const w = createWorld(room, HERO, { ...GRUNT, aggroRange: 5 })
    run(w, 300)
    expect(w.hero.hp).toBeLessThan(HERO.maxHp)
  })

  it('a swarm spreads into a ring around the hero instead of stacking, and never pushes the hero', () => {
    const room = parseRoom(['#########', '#.......#', '#...H...#', '#.MM.MM.#', '#.......#', '#########'])
    const w = createWorld(room, { ...HERO, maxHp: 10_000 }, { ...GRUNT, aggroRange: 6 })
    run(w, 300)
    expect(w.hero.pos).toEqual({ x: 4.5, y: 2.5 })
    for (const a of w.monsters) {
      expect(distance(a.pos, w.hero.pos)).toBeLessThanOrEqual(GRUNT.attackRange + 0.3)
      for (const b of w.monsters) if (a !== b) expect(distance(a.pos, b.pos)).toBeGreaterThan(0.4)
    }
  })

  it('hero ordered to attack walks over and kills the monster', () => {
    const w = createWorld(FAR_MONSTER, HERO, GRUNT)
    run(w, 240, [{ type: 'attack', targetId: w.monsters[0].id }])
    expect(w.monsters).toHaveLength(0)
    expect(w.hero.order.type).toBe('idle')
    expect(w.hero.hp).toBeGreaterThan(0)
  })

  it('hero death freezes the simulation', () => {
    const w = createWorld(NEAR_MONSTER, { ...HERO, maxHp: 5 }, GRUNT)
    run(w, 120)
    expect(w.status).toBe('dead')
    const frozenAt = w.tick
    run(w, 10)
    expect(w.tick).toBe(frozenAt)
  })
})

describe('regeneration', () => {
  it('regains HP over time up to the maximum', () => {
    const w = createWorld(OPEN, { ...HERO, regen: 2 }, GRUNT)
    w.hero.hp = 50
    run(w, 60)
    expect(w.hero.hp).toBeCloseTo(52)
    w.hero.hp = HERO.maxHp - 0.01
    run(w, 60)
    expect(w.hero.hp).toBe(HERO.maxHp)
  })
})

describe('torch and fog', () => {
  it('explores tiles inside the torch radius and remembers them', () => {
    const w = createWorld(LONG, HERO, GRUNT)
    const explored = (x: number) => w.explored[LONG.width + x]
    expect(explored(5)).toBe(true)
    expect(explored(20)).toBe(false)
    run(w, 420, [{ type: 'move', to: { x: 25.5, y: 1.5 } }])
    expect(explored(20)).toBe(true)
    expect(explored(5)).toBe(true)
    expect(isLit(w, { x: 5.5, y: 1.5 })).toBe(false)
  })

  it('cannot click a monster hidden in the dark', () => {
    const w = createWorld(DARK_MONSTER, HERO, GRUNT)
    expect(unitAt(w, { x: 20.5, y: 1.5 })).toBeUndefined()
  })
})

describe('unitAt', () => {
  it('finds a lit monster under the pointer, nothing on empty floor', () => {
    const w = createWorld(FAR_MONSTER, HERO, GRUNT)
    expect(unitAt(w, { x: 5.6, y: 1.4 })?.id).toBe(w.monsters[0].id)
    expect(unitAt(w, { x: 3.5, y: 1.5 })).toBeUndefined()
  })
})

it('same commands give the same world (deterministic)', () => {
  const play = () => {
    const w = createWorld(FAR_MONSTER, HERO, GRUNT)
    run(w, 50, [{ type: 'move', to: { x: 3.2, y: 1.4 } }])
    run(w, 200, [{ type: 'attack', targetId: w.monsters[0].id }])
    step(w, [])
    return JSON.stringify(w)
  }
  expect(play()).toBe(play())
})
```

- [ ] **Step 4: Run to verify it fails**

Run: `npx vitest run src/sim/world.test.ts`
Expected: FAIL. `createWorld` still takes text rows, and `isLit` does not exist yet.

- [ ] **Step 5: Append `followPath` and `nudge` to `src/sim/movement.ts`** (keep everything already there)

```ts
/** Walks `unit` along `unit.path`. Returns true when the path is used up or blocked. */
export function followPath(unit: Unit, room: Room, dt: number): boolean {
  const next = unit.path[0]
  if (!next) return true
  if (moveToward(unit, next, room, dt)) {
    if (distance(unit.pos, next) < 1e-6) unit.path.shift()
    else unit.path = [] // blocked: give up rather than push against a wall
  }
  return unit.path.length === 0
}

/** Shifts `unit` by dx, dy, per axis, skipping any axis that would put it inside a wall. */
export function nudge(unit: Unit, dx: number, dy: number, room: Room): void {
  const r = unit.stats.radius
  if (!blocked(room, unit.pos.x + dx, unit.pos.y, r)) unit.pos.x += dx
  if (!blocked(room, unit.pos.x, unit.pos.y + dy, r)) unit.pos.y += dy
}
```

- [ ] **Step 6: Replace `src/sim/world.ts`**

```ts
import { distance, followPath, nudge } from './movement'
import { findPath } from './path'
import type { Command, Room, Unit, UnitStats, Vec, World } from './types'

export const TICKS_PER_SECOND = 60
const TICK_DT = 1 / TICKS_PER_SECOND
/** Extra tiles around a monster that still count as clicking it (fingers are fat). */
const CLICK_SLOP = 0.2
/** A chasing unit plans its path again this often, because its target keeps moving. */
const REPATH_TICKS = 15
/** A monster gives up if the walk to the hero is longer than this many times its aggro range. */
const CHASE_LIMIT = 2

export function createWorld(room: Room, heroStats: UnitStats, monsterStats: UnitStats): World {
  let nextId = 1
  const spawn = (pos: Vec, stats: UnitStats): Unit => ({
    id: nextId++,
    pos: { ...pos },
    hp: stats.maxHp,
    stats,
    cooldown: 0,
    order: { type: 'idle' },
    path: [],
    repathIn: 0,
  })
  const world: World = {
    tick: 0,
    room,
    hero: spawn(room.heroSpawn, heroStats),
    monsters: room.monsterSpawns.map((p) => spawn(p, monsterStats)),
    explored: room.walls.map(() => false),
    status: 'playing',
  }
  markExplored(world)
  return world
}

/** Inside the hero's torch radius. */
export function isLit(world: World, p: Vec): boolean {
  return distance(p, world.hero.pos) <= (world.hero.stats.lightRadius ?? 0)
}

/** The visible monster under a pointer, if any. */
export function unitAt(world: World, p: Vec): Unit | undefined {
  return world.monsters.find((m) => isLit(world, m.pos) && distance(m.pos, p) <= m.stats.radius + CLICK_SLOP)
}

/** Advances the world one fixed tick. The latest command replaces the hero's order. */
export function step(world: World, commands: Command[]): void {
  if (world.status !== 'playing') return
  for (const c of commands) giveOrder(world, c)

  actHero(world)
  for (const m of world.monsters) actMonster(world, m)

  world.monsters = world.monsters.filter((m) => m.hp > 0)
  separate(world)
  if (world.hero.hp <= 0) world.status = 'dead'
  else world.hero.hp = Math.min(world.hero.stats.maxHp, world.hero.hp + (world.hero.stats.regen ?? 0) * TICK_DT)
  for (const u of [world.hero, ...world.monsters]) {
    u.cooldown = Math.max(0, u.cooldown - 1)
    u.repathIn = Math.max(0, u.repathIn - 1)
  }
  markExplored(world)
  world.tick++
}

function giveOrder(world: World, c: Command): void {
  const hero = world.hero
  if (c.type === 'move') {
    const path = findPath(world.room, hero.pos, c.to)
    if (!path) return // a click on a wall or outside the map: ignore it
    hero.order = c
    hero.path = path
  } else {
    hero.order = c
    hero.path = []
    hero.repathIn = 0
  }
}

/** Close the distance along a path, then hit whenever the cooldown allows. */
function engage(attacker: Unit, target: Unit, room: Room, maxPath: number): void {
  if (distance(attacker.pos, target.pos) <= attacker.stats.attackRange) {
    attacker.path = []
    if (attacker.cooldown === 0) {
      target.hp -= attacker.stats.damage
      attacker.cooldown = Math.round(attacker.stats.attackCooldown * TICKS_PER_SECOND)
    }
    return
  }
  if (attacker.repathIn === 0 || attacker.path.length === 0) {
    attacker.path = findPath(room, attacker.pos, target.pos, maxPath) ?? []
    attacker.repathIn = REPATH_TICKS
  }
  followPath(attacker, room, TICK_DT)
}

function actHero(world: World): void {
  const hero = world.hero
  const order = hero.order
  if (order.type === 'move') {
    if (followPath(hero, world.room, TICK_DT)) hero.order = { type: 'idle' }
  } else if (order.type === 'attack') {
    const target = world.monsters.find((m) => m.id === order.targetId && m.hp > 0)
    if (target) engage(hero, target, world.room, Infinity)
    else hero.order = { type: 'idle' }
  }
}

function actMonster(world: World, monster: Unit): void {
  if (monster.hp <= 0) return
  const aggro = monster.stats.aggroRange ?? 0
  if (distance(monster.pos, world.hero.pos) <= aggro) engage(monster, world.hero, world.room, aggro * CHASE_LIMIT)
}

/**
 * Pushes overlapping units apart so a swarm forms a ring instead of one stack.
 * Two monsters share the push; a monster touching the hero takes all of it, so the hero is never shoved.
 * ponytail: O(n²) over all units, fine for ~50. Use a spatial grid if counts reach the hundreds.
 */
function separate(world: World): void {
  const all = [world.hero, ...world.monsters]
  for (let i = 0; i < all.length; i++) {
    for (let j = i + 1; j < all.length; j++) {
      const a = all[i]
      const b = all[j]
      const d = distance(a.pos, b.pos)
      const overlap = a.stats.radius + b.stats.radius - d
      if (overlap <= 0) continue
      // Exactly on top of each other: push along x so the result stays deterministic.
      const nx = d > 0 ? (b.pos.x - a.pos.x) / d : 1
      const ny = d > 0 ? (b.pos.y - a.pos.y) / d : 0
      const aShare = a === world.hero ? 0 : overlap / 2
      const bShare = a === world.hero ? overlap : overlap / 2
      nudge(a, -nx * aShare, -ny * aShare, world.room)
      nudge(b, nx * bShare, ny * bShare, world.room)
    }
  }
}

/** Marks every tile whose centre is inside the torch radius as explored. */
function markExplored(world: World): void {
  const { room, hero } = world
  const r = hero.stats.lightRadius ?? 0
  for (let y = Math.max(0, Math.floor(hero.pos.y - r)); y <= Math.min(room.height - 1, hero.pos.y + r); y++) {
    for (let x = Math.max(0, Math.floor(hero.pos.x - r)); x <= Math.min(room.width - 1, hero.pos.x + r); x++) {
      if (isLit(world, { x: x + 0.5, y: y + 0.5 })) world.explored[y * room.width + x] = true
    }
  }
}
```

- [ ] **Step 7: Keep `src/main.ts` compiling**

`createWorld` now takes a `Room`. In `src/main.ts`, add `import { parseRoom } from './sim/room'` and change the world line to:
```ts
const world = createWorld(parseRoom(room), units.hero, units.grunt)
```
(Task 5 replaces this with the generator.)

- [ ] **Step 8: Run everything**

Run: `npm test && npx tsc`
Expected: all test files pass (rng, generate, path, room, boundary, world) and there are no type errors. If a timing test fails, check the tick math before loosening it: the hero walks 1/15 tile per tick, and every waypoint can cost up to one extra tick.

- [ ] **Step 9: Commit**

```bash
git add src/sim src/main.ts
git commit -m "feat(sim): units follow A* paths; torch lights and explores tiles"
```

---

### Task 5: Camera, fog and seeded runs in the browser

**Files:**
- Modify: `src/render/renderer.ts` (replace entirely), `src/main.ts` (replace entirely), `src/content/units.json`
- Delete: `src/content/room.json`

- [ ] **Step 1: Torch and regen for the hero, weaker grunts, in `src/content/units.json`**

```json
{
  "hero": { "maxHp": 100, "speed": 4, "damage": 10, "attackRange": 1, "attackCooldown": 0.5, "radius": 0.3, "lightRadius": 6, "regen": 2 },
  "grunt": { "maxHp": 20, "speed": 2.5, "damage": 2, "attackRange": 0.9, "attackCooldown": 1, "radius": 0.3, "aggroRange": 6 }
}
```

- [ ] **Step 2: Replace `src/render/renderer.ts`**

```ts
import { Application, Container, Graphics, Text } from 'pixi.js'
import type { Vec, World } from '../sim/types'
import { isLit } from '../sim/world'

const TILE = 32
/** How many tiles fit across the shorter side of the screen. */
const VIEW_TILES = 15
// ponytail: coloured shapes and a hard-edged torch. Sprites and a soft light falloff come in milestone 5.
const COLOR = {
  floor: 0x2a2a33,
  floorSeen: 0x141418,
  wall: 0x4a4a58,
  wallSeen: 0x24242b,
  hero: 0x4fa3ff,
  monster: 0xd9534f,
  hpBack: 0x000000,
  hpFill: 0x5cb85c,
}

export function createRenderer(app: Application, seed: number) {
  const scene = new Container()
  const map = new Graphics()
  const units = new Graphics()
  scene.addChild(map, units)
  const hud = new Text({ text: '', style: { fill: 0xffffff, fontSize: 18, fontFamily: 'sans-serif' } })
  hud.position.set(12, 12)
  app.stage.addChild(scene, hud)

  /** Centres the camera on the hero without showing past the map's edge. Runs every frame, so resizes just work. */
  function placeCamera(w: World): void {
    const scale = Math.min(app.screen.width, app.screen.height) / (VIEW_TILES * TILE)
    scene.scale.set(scale)
    const offset = (screenPx: number, mapTiles: number, heroTiles: number) => {
      const mapPx = mapTiles * TILE * scale
      if (mapPx <= screenPx) return (screenPx - mapPx) / 2
      return -Math.min(Math.max(heroTiles * TILE * scale - screenPx / 2, 0), mapPx - screenPx)
    }
    scene.position.set(
      offset(app.screen.width, w.room.width, w.hero.pos.x),
      offset(app.screen.height, w.room.height, w.hero.pos.y),
    )
  }

  /** Explored tiles on screen only: lit ones bright, remembered ones dim. Never-seen tiles stay black. */
  function drawMap(w: World): void {
    map.clear()
    const { room, explored } = w
    const topLeft = toWorld({ x: 0, y: 0 })
    const bottomRight = toWorld({ x: app.screen.width, y: app.screen.height })
    const x0 = Math.max(0, Math.floor(topLeft.x))
    const x1 = Math.min(room.width - 1, Math.floor(bottomRight.x))
    const y0 = Math.max(0, Math.floor(topLeft.y))
    const y1 = Math.min(room.height - 1, Math.floor(bottomRight.y))
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const i = y * room.width + x
        if (!explored[i]) continue
        const lit = isLit(w, { x: x + 0.5, y: y + 0.5 })
        const color = room.walls[i] ? (lit ? COLOR.wall : COLOR.wallSeen) : lit ? COLOR.floor : COLOR.floorSeen
        map.rect(x * TILE, y * TILE, TILE, TILE).fill(color)
      }
    }
  }

  function drawUnits(w: World): void {
    units.clear()
    for (const u of [w.hero, ...w.monsters.filter((m) => isLit(w, m.pos))]) {
      const cx = u.pos.x * TILE
      const cy = u.pos.y * TILE
      units.circle(cx, cy, u.stats.radius * TILE).fill(u === w.hero ? COLOR.hero : COLOR.monster)
      const barW = TILE * 0.8
      const barY = cy - u.stats.radius * TILE - 8
      units.rect(cx - barW / 2, barY, barW, 4).fill(COLOR.hpBack)
      units.rect(cx - barW / 2, barY, (barW * Math.max(0, u.hp)) / u.stats.maxHp, 4).fill(COLOR.hpFill)
    }
  }

  function draw(w: World): void {
    placeCamera(w)
    drawMap(w)
    drawUnits(w)
    hud.text =
      w.status === 'dead'
        ? `You died. Reload to retry seed ${seed}.`
        : w.monsters.length === 0
          ? `Dungeon cleared! Seed ${seed}`
          : `Seed ${seed} · HP ${Math.ceil(w.hero.hp)} / ${w.hero.stats.maxHp}`
  }

  function toWorld(screen: Vec): Vec {
    return { x: (screen.x - scene.x) / scene.scale.x / TILE, y: (screen.y - scene.y) / scene.scale.y / TILE }
  }

  return { draw, toWorld }
}
```

- [ ] **Step 3: Replace `src/main.ts`**

```ts
import { Application } from 'pixi.js'
import dungeon from './content/dungeon.json'
import units from './content/units.json'
import { createRenderer } from './render/renderer'
import { generateDungeon } from './sim/generate'
import type { Command } from './sim/types'
import { TICKS_PER_SECOND, createWorld, step, unitAt } from './sim/world'

const TICK_MS = 1000 / TICKS_PER_SECOND
/** After a stalled or hidden tab, don't fast-forward minutes of game in one frame. */
const MAX_FRAME_MS = 250

/** The seed comes from ?seed= so a link replays the same dungeon. Without a valid one, pick one and put it in the URL. */
function readSeed(): number {
  const url = new URL(location.href)
  const raw = url.searchParams.get('seed') ?? ''
  if (/^\d{1,9}$/.test(raw)) return Number(raw)
  const seed = Math.floor(Math.random() * 1e9)
  url.searchParams.set('seed', String(seed))
  history.replaceState(null, '', url)
  return seed
}

const seed = readSeed()
const app = new Application()
await app.init({ resizeTo: window, background: '#000000', antialias: true })
document.body.appendChild(app.canvas)

const world = createWorld(generateDungeon(seed, dungeon).room, units.hero, units.grunt)
const renderer = createRenderer(app, seed)
const pending: Command[] = []

// Pointer events cover mouse and touch alike.
app.stage.eventMode = 'static'
app.stage.hitArea = app.screen
app.stage.on('pointerdown', (e) => {
  const p = renderer.toWorld(e.global)
  const target = unitAt(world, p)
  pending.push(target ? { type: 'attack', targetId: target.id } : { type: 'move', to: p })
})

// Fixed timestep: the sim always advances in whole ticks, however fast the screen refreshes.
let acc = 0
app.ticker.add((ticker) => {
  acc += Math.min(ticker.deltaMS, MAX_FRAME_MS)
  while (acc >= TICK_MS) {
    step(world, pending.splice(0))
    acc -= TICK_MS
  }
  renderer.draw(world)
})
```

- [ ] **Step 4: Delete the hand-made room**

```bash
git rm src/content/room.json
```

- [ ] **Step 5: Type-check, test, build**

Run: `npm run build && npm test`
Expected: no type errors, all tests pass, `dist/` produced.

- [ ] **Step 6: Play it in the browser (milestone "done when")**

Run: `npm run dev` and open the URL without a query string.
Check:
1. The URL gains `?seed=<number>` and the HUD shows the same seed. Reloading gives the same dungeon. `?seed=1` and `?seed=2` give different ones. `?seed=abc` is replaced by a random seed.
2. The camera follows the hero and stops at the map edges. About 15 tiles fit across the short side.
3. Only the torch circle is bright. Walked-through areas stay dim, and never-seen areas are black.
4. Clicking far across a room, or into a corridor, walks there around walls, with no sticking. Clicking a wall does nothing.
5. Grunts show up only inside the torch light. They chase around corners, and clicking one attacks it.
6. Walking into a room of grunts gets you swarmed: they surround the hero in a ring without stacking, each dies in 2 hits, and HP drops fast but regenerates when you back off.
7. In DevTools phone emulation (portrait, touch), taps work and the view still shows about 15 tiles across.

Stop the server.

- [ ] **Step 7: Commit**

```bash
git add src/render/renderer.ts src/main.ts src/content/units.json
git commit -m "feat: generated, seeded dungeon with camera, torch and fog"
```

---

### Task 6: Update CLAUDE.md

**Files:**
- Modify: `CLAUDE.md`

- [ ] **Step 1: In `## Layout`, replace the `src/content/` bullet and the milestone line under it with**

```markdown
- `src/content/`: generator settings (`dungeon.json`) and unit stats (`units.json`). `generate.test.ts` checks connectivity over 300 seeds *with the shipped `dungeon.json`*, so map-setting changes are guarded. Other sim tests use their own stats in `src/sim/test-fixtures.ts` and text rooms via `parseRoom`.
- The `Room` type is the whole tile map; the generator's rectangles are `Rect`.
- A run's seed is `?seed=` in the URL (`main.ts`); everything random in the sim goes through `createRng(seed)`.

Milestones 1–2 are done: generated dungeon, A* pathing, torch and fog. Next: milestone 3 (keys, exit, win and lose).
```

- [ ] **Step 2: Commit**

```bash
git add CLAUDE.md
git commit -m "docs: update CLAUDE.md for milestone 2"
```
