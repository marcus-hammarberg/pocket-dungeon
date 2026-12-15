# Walking Skeleton (Milestone 1) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A hero click-moves (mouse or touch) around a hand-made room in the browser, and one monster chases the hero and can be killed.

**Architecture:** `src/sim/` is a pure TypeScript simulation that advances in fixed 60 Hz ticks: `step(world, commands)` mutates a plain `World` object. It never imports PixiJS, touches the DOM, or reads the clock or `Math.random`, and a test enforces that. `src/render/` reads the `World` and draws it with PixiJS. `src/main.ts` turns pointer events into `Command`s and runs a fixed-timestep accumulator on the Pixi ticker. Unit stats and the room layout live in JSON under `src/content/`.

**Tech Stack:** TypeScript (strict), Vite, PixiJS v8, Vitest.

**Deliberately skipped (with when to add):**
- A\* pathfinding: milestone 2. Units move in a straight line and slide along walls, so a monster can get stuck behind a pillar. That is expected for now.
- Seeded RNG: nothing is random yet. It arrives with dungeon generation in milestone 2.
- Asset manifest: everything is drawn as coloured shapes. Add the manifest with the first real sprite file.
- Render interpolation: the 60 Hz tick matches typical display refresh. Add interpolation if the tick rate drops.
- ESLint: `tsc --strict` plus the boundary test cover the rules that matter now.
- Restart button, win/lose screens: milestone 3. For now a HUD message says "reload".

---

## File structure

| File | Responsibility |
| --- | --- |
| `package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`, `.gitignore` | Project scaffold |
| `src/sim/types.ts` | `Vec`, `Command`, `Order`, `Room`, `UnitStats`, `Unit`, `World` |
| `src/sim/room.ts` | Parse a room from text rows, wall lookup |
| `src/sim/movement.ts` | `distance`, `moveToward` with wall sliding |
| `src/sim/world.ts` | `createWorld`, `step` (orders, chase AI, combat), `unitAt` |
| `src/sim/test-fixtures.ts` | Test-only stats and a `run()` helper |
| `src/sim/room.test.ts`, `src/sim/world.test.ts` | Behaviour tests |
| `src/sim/boundary.test.ts` | Enforces "no PixiJS / DOM / clock / Math.random in sim" |
| `src/content/room.json`, `src/content/units.json` | Hand-made room and unit stats (content is data) |
| `src/render/renderer.ts` | Draws room, units, HP bars, HUD; screen↔world coords |
| `src/main.ts` | Pixi app, input → commands, fixed-timestep loop |

Coordinates in the sim are in **tiles** (floats). Tile (x, y) covers `[x, x+1) × [y, y+1)`. The renderer multiplies by 32 px.

---

### Task 1: Scaffold Vite + TypeScript + PixiJS

**Files:**
- Create: `.gitignore`, `package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`, `src/main.ts` (temporary)

- [ ] **Step 1: Init git and write `.gitignore`**

```bash
cd /Users/marcushammarberg/Projects/pocket-dungeon && git init
```

`.gitignore`:
```
node_modules
dist
.DS_Store
```

- [ ] **Step 2: Write `package.json`**

```json
{
  "name": "pocket-dungeon",
  "private": true,
  "version": "0.0.0",
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "tsc && vite build",
    "preview": "vite preview",
    "test": "vitest run",
    "test:watch": "vitest"
  }
}
```

- [ ] **Step 3: Install dependencies**

```bash
npm install pixi.js && npm install -D vite typescript vitest
```
Expected: installs cleanly. Check that `pixi.js` in `package.json` is `^8.x`. The code below uses the v8 API (`await app.init`, `g.rect().fill()`). Stop and flag it if a different major version was installed.

- [ ] **Step 4: Write `tsconfig.json`**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "lib": ["ES2022", "DOM", "DOM.Iterable"],
    "types": ["vite/client"],
    "strict": true,
    "noUnusedLocals": true,
    "noUnusedParameters": true,
    "resolveJsonModule": true,
    "isolatedModules": true,
    "skipLibCheck": true,
    "noEmit": true
  },
  "include": ["src"]
}
```

- [ ] **Step 5: Write `vite.config.ts`** (relative base so `dist/` works on any static host or sub-path)

```ts
import { defineConfig } from 'vite'

export default defineConfig({ base: './' })
```

- [ ] **Step 6: Write `index.html`**

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Pocket Dungeon</title>
    <style>
      html, body { margin: 0; height: 100%; overflow: hidden; background: #0d0d10; touch-action: none; }
    </style>
  </head>
  <body>
    <script type="module" src="/src/main.ts"></script>
  </body>
</html>
```

- [ ] **Step 7: Write temporary `src/main.ts`** (replaced in Task 5)

```ts
import { Application } from 'pixi.js'

const app = new Application()
await app.init({ resizeTo: window, background: '#0d0d10' })
document.body.appendChild(app.canvas)
```

- [ ] **Step 8: Verify build and dev server**

Run: `npm run build`
Expected: no type errors, `dist/index.html` produced.

Run: `npm run dev`, open the printed URL.
Expected: a full-window dark canvas and no console errors. Stop the server.

- [ ] **Step 9: Commit**

```bash
git add .gitignore package.json package-lock.json tsconfig.json vite.config.ts index.html src/main.ts CLAUDE.md docs
git commit -m "chore: scaffold Vite, TypeScript and PixiJS"
```

---

### Task 2: Sim types and room parsing

**Files:**
- Create: `src/sim/types.ts`, `src/sim/room.ts`
- Test: `src/sim/room.test.ts`

- [ ] **Step 1: Write `src/sim/types.ts`**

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
```

- [ ] **Step 2: Write the failing test `src/sim/room.test.ts`**

```ts
import { describe, expect, it } from 'vitest'
import { isWall, parseRoom } from './room'

describe('parseRoom', () => {
  it('reads size, walls and spawns', () => {
    const room = parseRoom(['####', '#HM#', '####'])
    expect(room.width).toBe(4)
    expect(room.height).toBe(3)
    expect(room.heroSpawn).toEqual({ x: 1.5, y: 1.5 })
    expect(room.monsterSpawns).toEqual([{ x: 2.5, y: 1.5 }])
    expect(isWall(room, 0.5, 0.5)).toBe(true)
    expect(isWall(room, 1.9, 1.1)).toBe(false)
  })

  it('treats everything outside the room as wall', () => {
    const room = parseRoom(['H.'])
    expect(isWall(room, -0.1, 0)).toBe(true)
    expect(isWall(room, 2, 0)).toBe(true)
    expect(isWall(room, 0, 1)).toBe(true)
  })

  it('rejects ragged rows, unknown tiles and a missing hero spawn', () => {
    expect(() => parseRoom(['H..', '..'])).toThrow(/length/)
    expect(() => parseRoom(['H?'])).toThrow(/Unknown room tile/)
    expect(() => parseRoom(['..'])).toThrow(/hero spawn/)
  })
})
```

- [ ] **Step 3: Run test to verify it fails**

Run: `npx vitest run src/sim/room.test.ts`
Expected: FAIL, cannot resolve `./room`.

- [ ] **Step 4: Write `src/sim/room.ts`**

```ts
import type { Room, Vec } from './types'

/** `#` wall, `.` floor, `H` hero spawn, `M` monster spawn (both on floor). */
export function parseRoom(lines: string[]): Room {
  const height = lines.length
  const width = lines[0]?.length ?? 0
  const walls: boolean[] = []
  const monsterSpawns: Vec[] = []
  let heroSpawn: Vec | undefined

  lines.forEach((line, y) => {
    if (line.length !== width) {
      throw new Error(`Room row ${y} has length ${line.length}, expected ${width}`)
    }
    for (let x = 0; x < width; x++) {
      const tile = line[x]
      if (!'#.HM'.includes(tile)) throw new Error(`Unknown room tile '${tile}' at ${x},${y}`)
      walls.push(tile === '#')
      const centre = { x: x + 0.5, y: y + 0.5 }
      if (tile === 'H') heroSpawn = centre
      if (tile === 'M') monsterSpawns.push(centre)
    }
  })

  if (!heroSpawn) throw new Error('Room has no hero spawn (H)')
  return { width, height, walls, heroSpawn, monsterSpawns }
}

export function isWall(room: Room, x: number, y: number): boolean {
  const tx = Math.floor(x)
  const ty = Math.floor(y)
  if (tx < 0 || ty < 0 || tx >= room.width || ty >= room.height) return true
  return room.walls[ty * room.width + tx]
}
```

- [ ] **Step 5: Run test to verify it passes**

Run: `npx vitest run src/sim/room.test.ts`
Expected: PASS (3 tests).

- [ ] **Step 6: Commit**

```bash
git add src/sim/types.ts src/sim/room.ts src/sim/room.test.ts
git commit -m "feat(sim): room parsing and wall lookup"
```

---

### Task 3: Boundary test (simulation stays headless and deterministic)

**Files:**
- Test: `src/sim/boundary.test.ts`

- [ ] **Step 1: Write `src/sim/boundary.test.ts`**

```ts
import { expect, it } from 'vitest'

// Vite's glob import gives us every sim source file as a string, with no Node APIs needed.
const sources = import.meta.glob(['./**/*.ts', '!./**/*.test.ts'], {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>

const FORBIDDEN = /from ['"]pixi|\bwindow\b|\bdocument\b|Math\.random|Date\.now|performance\.now/

it('simulation never touches PixiJS, the DOM, the clock or Math.random', () => {
  expect(Object.keys(sources).length).toBeGreaterThanOrEqual(2)
  for (const [file, code] of Object.entries(sources)) {
    expect(code, file).not.toMatch(FORBIDDEN)
  }
})
```

- [ ] **Step 2: Run it**

Run: `npx vitest run src/sim/boundary.test.ts`
Expected: PASS. Sanity check: temporarily add `Math.random()` to `src/sim/room.ts`, confirm the test FAILS naming that file, then revert.

- [ ] **Step 3: Commit**

```bash
git add src/sim/boundary.test.ts
git commit -m "test(sim): enforce headless, deterministic simulation"
```

---

### Task 4: Movement, orders, chase AI and combat

**Files:**
- Create: `src/sim/movement.ts`, `src/sim/world.ts`, `src/sim/test-fixtures.ts`
- Test: `src/sim/world.test.ts`

- [ ] **Step 1: Write `src/sim/test-fixtures.ts`** (fixed stats so balancing the JSON never breaks tests)

```ts
import type { Command, UnitStats, World } from './types'
import { step } from './world'

export const HERO: UnitStats = { maxHp: 100, speed: 4, damage: 10, attackRange: 1, attackCooldown: 0.5, radius: 0.3 }
export const GRUNT: UnitStats = { maxHp: 30, speed: 2, damage: 5, attackRange: 0.9, attackCooldown: 1, radius: 0.3, aggroRange: 3 }

/** Runs `ticks` ticks, sending `commands` on the first one. */
export function run(world: World, ticks: number, commands: Command[] = []): void {
  step(world, commands)
  for (let i = 1; i < ticks; i++) step(world, [])
}
```

- [ ] **Step 2: Write the failing test `src/sim/world.test.ts`**

```ts
import { describe, expect, it } from 'vitest'
import { GRUNT, HERO, run } from './test-fixtures'
import { distance } from './movement'
import { createWorld, step, unitAt } from './world'

const OPEN = ['##########', '#H.......#', '#........#', '##########']
const FAR_MONSTER = ['##########', '#H...M...#', '##########'] // 4 tiles apart, outside aggro 3
const NEAR_MONSTER = ['#########', '#H.M....#', '#########'] // 2 tiles apart, inside aggro 3

describe('hero movement', () => {
  it('walks to a clicked floor point and goes idle', () => {
    const w = createWorld(OPEN, HERO, GRUNT)
    run(w, 120, [{ type: 'move', to: { x: 8.5, y: 2.5 } }])
    expect(w.hero.pos.x).toBeCloseTo(8.5)
    expect(w.hero.pos.y).toBeCloseTo(2.5)
    expect(w.hero.order.type).toBe('idle')
  })

  it('stops at walls and gives up when stuck', () => {
    const w = createWorld(OPEN, HERO, GRUNT)
    run(w, 300, [{ type: 'move', to: { x: 20, y: 1.5 } }])
    expect(w.hero.pos.x).toBeGreaterThan(8.5)
    expect(w.hero.pos.x + HERO.radius).toBeLessThan(9)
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

describe('unitAt', () => {
  it('finds a monster under the pointer, nothing on empty floor', () => {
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

- [ ] **Step 3: Run test to verify it fails**

Run: `npx vitest run src/sim/world.test.ts`
Expected: FAIL, cannot resolve `./world` / `./movement`.

- [ ] **Step 4: Write `src/sim/movement.ts`**

```ts
import { isWall } from './room'
import type { Room, Unit, Vec } from './types'

export function distance(a: Vec, b: Vec): number {
  return Math.hypot(a.x - b.x, a.y - b.y)
}

function blocked(room: Room, x: number, y: number, r: number): boolean {
  return isWall(room, x - r, y - r) || isWall(room, x + r, y - r) || isWall(room, x - r, y + r) || isWall(room, x + r, y + r)
}

/**
 * Moves `unit` up to `speed * dt` tiles straight toward `target`, resolving x and y
 * separately so it slides along walls. Returns true when done: arrived or made no progress.
 * ponytail: straight line, no pathfinding. A* replaces this in milestone 2.
 */
export function moveToward(unit: Unit, target: Vec, room: Room, dt: number): boolean {
  const dist = distance(unit.pos, target)
  if (dist < 1e-6) return true
  const stepLen = Math.min(unit.stats.speed * dt, dist)
  const nx = unit.pos.x + ((target.x - unit.pos.x) / dist) * stepLen
  const ny = unit.pos.y + ((target.y - unit.pos.y) / dist) * stepLen
  const { x: ox, y: oy } = unit.pos
  const r = unit.stats.radius
  if (!blocked(room, nx, unit.pos.y, r)) unit.pos.x = nx
  if (!blocked(room, unit.pos.x, ny, r)) unit.pos.y = ny
  const stuck = unit.pos.x === ox && unit.pos.y === oy
  return stuck || distance(unit.pos, target) < 1e-6
}
```

- [ ] **Step 5: Write `src/sim/world.ts`**

```ts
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
```

- [ ] **Step 6: Run all tests**

Run: `npm test`
Expected: PASS, all tests in `room.test.ts`, `boundary.test.ts`, `world.test.ts`. If a timing-based test fails, check the tick math before changing the test: the hero covers 4 tiles/s = 1/15 tile per tick, and attacks repeat every 30 ticks.

- [ ] **Step 7: Commit**

```bash
git add src/sim
git commit -m "feat(sim): click-move, chase AI and melee combat in fixed ticks"
```

---

### Task 5: Content, renderer and game loop

**Files:**
- Create: `src/content/room.json`, `src/content/units.json`, `src/render/renderer.ts`
- Modify: `src/main.ts` (replace entirely)

- [ ] **Step 1: Write `src/content/room.json`** (20×12, two pillars to show wall sliding)

```json
[
  "####################",
  "#..................#",
  "#.H................#",
  "#..................#",
  "#.....##...........#",
  "#.....##...........#",
  "#..................#",
  "#............##....#",
  "#............##..M.#",
  "#..................#",
  "#..................#",
  "####################"
]
```

- [ ] **Step 2: Write `src/content/units.json`**

```json
{
  "hero": { "maxHp": 100, "speed": 4, "damage": 10, "attackRange": 1, "attackCooldown": 0.5, "radius": 0.3 },
  "grunt": { "maxHp": 30, "speed": 2.5, "damage": 5, "attackRange": 0.9, "attackCooldown": 1, "radius": 0.3, "aggroRange": 6 }
}
```

- [ ] **Step 3: Write `src/render/renderer.ts`**

```ts
import { Application, Container, Graphics, Text } from 'pixi.js'
import type { Vec, World } from '../sim/types'

const TILE = 32
// ponytail: coloured shapes instead of sprites. The asset manifest arrives with the first real sprite.
const COLOR = { wall: 0x3a3a46, floor: 0x1e1e24, hero: 0x4fa3ff, monster: 0xd9534f, hpBack: 0x000000, hpFill: 0x5cb85c }

export function createRenderer(app: Application, world: World) {
  const { room } = world
  const scene = new Container()
  const tiles = new Graphics()
  for (let y = 0; y < room.height; y++) {
    for (let x = 0; x < room.width; x++) {
      tiles.rect(x * TILE, y * TILE, TILE, TILE).fill(room.walls[y * room.width + x] ? COLOR.wall : COLOR.floor)
    }
  }
  const units = new Graphics()
  scene.addChild(tiles, units)
  const hud = new Text({ text: '', style: { fill: 0xffffff, fontSize: 18, fontFamily: 'sans-serif' } })
  hud.position.set(12, 12)
  app.stage.addChild(scene, hud)

  /** Scale the room to fit the window and centre it. Runs every frame so resizes just work. */
  function fit(): void {
    const scale = Math.min(app.screen.width / (room.width * TILE), app.screen.height / (room.height * TILE))
    scene.scale.set(scale)
    scene.position.set((app.screen.width - room.width * TILE * scale) / 2, (app.screen.height - room.height * TILE * scale) / 2)
  }

  function draw(w: World): void {
    fit()
    units.clear()
    for (const u of [w.hero, ...w.monsters]) {
      const cx = u.pos.x * TILE
      const cy = u.pos.y * TILE
      units.circle(cx, cy, u.stats.radius * TILE).fill(u === w.hero ? COLOR.hero : COLOR.monster)
      const barW = TILE * 0.8
      const barY = cy - u.stats.radius * TILE - 8
      units.rect(cx - barW / 2, barY, barW, 4).fill(COLOR.hpBack)
      units.rect(cx - barW / 2, barY, (barW * Math.max(0, u.hp)) / u.stats.maxHp, 4).fill(COLOR.hpFill)
    }
    hud.text =
      w.status === 'dead'
        ? 'You died. Reload to try again.'
        : w.monsters.length === 0
          ? 'Monster slain! Reload to play again.'
          : `HP ${w.hero.hp} / ${w.hero.stats.maxHp}`
  }

  function toWorld(screen: Vec): Vec {
    return { x: (screen.x - scene.x) / scene.scale.x / TILE, y: (screen.y - scene.y) / scene.scale.y / TILE }
  }

  return { draw, toWorld }
}
```

- [ ] **Step 4: Replace `src/main.ts`**

```ts
import { Application } from 'pixi.js'
import room from './content/room.json'
import units from './content/units.json'
import { createRenderer } from './render/renderer'
import type { Command } from './sim/types'
import { TICKS_PER_SECOND, createWorld, step, unitAt } from './sim/world'

const TICK_MS = 1000 / TICKS_PER_SECOND
/** After a stalled or hidden tab, don't fast-forward minutes of game in one frame. */
const MAX_FRAME_MS = 250

const app = new Application()
await app.init({ resizeTo: window, background: '#0d0d10', antialias: true })
document.body.appendChild(app.canvas)

const world = createWorld(room, units.hero, units.grunt)
const renderer = createRenderer(app, world)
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

- [ ] **Step 5: Type-check, test, build**

Run: `npm run build && npm test`
Expected: no type errors, all tests pass, `dist/` produced.

- [ ] **Step 6: Play it in the browser (milestone "done when")**

Run: `npm run dev`, open the URL.
Check:
1. Clicking floor walks the blue hero there. Clicking a pillar or wall makes the hero slide and stop.
2. Walking within about 6 tiles of the red monster makes it chase. Standing still lets it hit you (HP drops in the HUD).
3. Clicking the monster walks over and attacks. After 3 hits it disappears and the HUD says "Monster slain!".
4. Letting it hit you without fighting back ends with "You died."
5. In DevTools device emulation (touch, phone size), the room scales to fit and taps behave like clicks.

Stop the server.

- [ ] **Step 7: Commit**

```bash
git add src/content src/render src/main.ts
git commit -m "feat: playable walking skeleton with PixiJS renderer"
```

---

### Task 6: Record commands in CLAUDE.md

**Files:**
- Modify: `CLAUDE.md`, replacing the `## Status` section

- [ ] **Step 1: Replace the Status section with**

```markdown
## Commands

- `npm run dev`: dev server with hot reload
- `npm test`: all tests once (Vitest); `npm run test:watch` to watch
- `npx vitest run src/sim/world.test.ts -t "kills the monster"`: one file / one test by name
- `npm run build`: type-check (`tsc`) then production build to `dist/` (relative base, any static host)

## Layout

- `src/sim/`: headless simulation. `step(world, commands)` advances one 60 Hz tick. `src/sim/boundary.test.ts` fails the build if sim code imports PixiJS, touches the DOM, or uses the clock or `Math.random`.
- `src/render/`: PixiJS, reads `World` only. Sim units are tiles; the renderer scales by 32 px.
- `src/main.ts`: pointer → `Command`, fixed-timestep accumulator on the Pixi ticker.
- `src/content/`: room layout and unit stats as JSON. Tests use their own stats in `src/sim/test-fixtures.ts`, so balancing never breaks tests.

Milestone 1 (walking skeleton) is done. Movement is straight-line with wall sliding; A* comes in milestone 2.
```

- [ ] **Step 2: Commit**

```bash
git add CLAUDE.md
git commit -m "docs: record commands and layout in CLAUDE.md"
```
