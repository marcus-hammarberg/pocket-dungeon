# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

- `npm run dev`: dev server with hot reload
- `npm run dev -- --host`: dev server reachable on the local network, to test on a phone over wifi
- `npm test`: all tests once (Vitest); `npm run test:watch` to watch
- `npx vitest run src/sim/world.test.ts -t "kills the monster"`: one file / one test by name
- `npm run build`: type-check (`tsc`) then production build to `dist/` (relative base, any static host)

## Layout

- `src/sim/`: headless simulation. `step(world, commands)` advances one 60 Hz tick. `src/sim/boundary.test.ts` fails the build if sim code imports PixiJS, touches the DOM, or uses the clock or `Math.random`.
- `src/render/`: PixiJS, reads `World` only. Sim units are tiles; `iso.ts` projects them to a 2:1 isometric grid.
- `src/main.ts`: pointer → `Command`, fixed-timestep accumulator on the Pixi ticker.
- `src/content/`: generator settings incl. props (`dungeon.json`), unit stats (`units.json`: the hero's bare hands, and each monster kind with its `dropChance`), weapon and armour bases with their loot weights, kind and rarity odds, and modifiers (`items.json`), the art manifest by id (`assets.json`) and look-only variation (`decor.json`). Props (tables, chairs, barrels) block their tile: the generator sets `walls` true there and lists them in `room.props`, placed last and kept only if all floor stays reachable. Chests (`room.chests`, count in `dungeon.json`) block their tile too and stand against a wall facing into the room (`chestFacing` in `room.ts`), placed before props with their front tile kept clear: 3 key chests (every key is in one; never the start or exit room) and 2–3 loot chests. The key total is `keysTotal(world)`, not `room.keys.length` (floor keys, now only in sim tests). `generate.test.ts` checks connectivity over 300 seeds *with the shipped `dungeon.json`*, so map-setting changes are guarded. Other sim tests use their own stats in `src/sim/test-fixtures.ts` and text rooms via `parseRoom`. `parseRoom` tiles: `#` wall, `.` floor, `H` hero, `M` monster (kind `grunt`, so tests pass `{ grunt: stats }` to `createWorld`), `K` key, `E` exit; an optional legend adds monster, prop and floor-item letters, `drops` (what a monster letter drops) and `chests` (a letter to `"key"` or an item; facing is worked out from the walls); an item there is a string (a Plain item of that base) or a spec `{ base, prefix?, suffix? }`.
- Loot: `rollDrops` (`src/sim/loot.ts`) decides each monster's drop at generation, from its own seed stream, so kill order never changes loot. A drop is an `ItemSpec` (base, optional prefix and suffix); `makeItem` (`src/sim/item.ts`) is the one place that turns it into a name, a rarity (from the modifier count: Plain, Fine, Rare) and effective numbers. A dying monster puts its drop in `world.items`. `rollDrops` also fills each empty (loot) chest from a chest stream of its own; opening a chest (`open` command and order: walk up, one swing) gives the key or item to the hero. Smart pickup (`pickUp` in `world.ts`): a weapon with more damage per second is equipped and the old one stowed; armour is worn only into an empty slot; the rest goes into `hero.belt`, whose size is `beltSlots` in `units.json`, or stays on the floor when it is full. Armour is a percent off every hit (capped at 60) and can add max HP (`maxHp(unit)`). `loot.test.ts` checks every seed has a weapon upgrade.
- The belt screen (`src/render/belt-screen.ts`, a `<dialog>` in `index.html`) pauses the game; its Equip and Drop buttons call `command(world, c)` directly, the same function `step` applies commands with.
- `?level=test` plays the hand-made `src/content/test-level.json` instead of a generated dungeon: four rooms, every monster and prop, a Plain dagger, a Padded vest, a Leather coat and a spare Plain dagger near the hero (the 3 belt pouches fill within 30 seconds, a later pickup stays on the floor and the pouches flash red), a Fine drop from the spider, a Rare from the zombie and a Leather coat of the Bear from the slime, the 3 keys in chests plus a loot chest near the start holding a Fine chain shirt, exit. A 30-second smoke test; `room.test.ts` checks it stays winnable.
- The `Room` type is the whole tile map; the generator's rectangles are `Rect`.
- A run's seed is `?seed=` in the URL (`main.ts`); everything random in the sim goes through `createRng(seed)`.

Milestones 1–3b are done: generated dungeon, A* pathing, torch and fog, 3 keys and a locked exit, win and lose screens, isometric view. Also done: furnished rooms, and five monster types pulled forward from milestone 5. Milestone 4 is done: 4a (weapon drops), 4b (rarity and modifiers), 4c (armour, bag, smart pickup) and 4d (chests, every key in one). Next: milestone 5 (content and feel), starting with 5a, the belt HUD that replaces the bag (decision record Dec 22 in `docs/decisions.md`). Parked ideas live in the parking lot in `docs/decisions.md`.

**Keep the Missing assets table in `docs/decisions.md` up to date.** Whenever a change adds something drawn or heard with a placeholder (a shape drawn in code, text standing in for an icon, a silent event), add a row: the asset, its placeholder now and where it lives, and the milestone that needs it. When real art or sound lands under an id in `assets.json`, remove the row.

## What this is

Pocket Dungeon (working title): a browser action RPG, one procedurally generated dungeon per run, 15 to 30 minutes long. Goal of every run: collect 3 keys, reach the exit, open it. Inspired by early Diablo but must not copy it: no Diablo names, art, monsters, items or assets.

The author is an experienced web developer, new to game development. Explain game-specific concepts (game loop, fixed ticks, procgen, pathfinding) when introducing them.

## Stack

TypeScript, Vite, PixiJS (2D, isometric), shipped as a static site. Mouse and touch click-to-move. No multiplayer, no other engine (Godot/Lua are parked).

## Architecture rules

These span the whole codebase; keep them when adding anything:

1. **Simulation is separate from rendering.** The simulation advances in fixed ticks and must not import PixiJS or touch the DOM. The renderer only reads simulation state and draws it.
2. **Deterministic by seed.** One seeded RNG drives dungeon layout, monster placement and loot. Never use `Math.random()` or wall-clock time in simulation code; same seed must give the same run.
3. **Content is data.** Monsters, items, modifiers and loot tables live in JSON, not code.
4. **Assets go through one manifest.** Sprites and sounds are referenced by id (monster/item/tile id → file), never by path in game code, so placeholders can be swapped without code changes.
5. **Test the simulation, not the pixels.** Unit tests cover dungeon connectivity (keys and exit always reachable, checked across many seeds), loot generation and combat rules.
6. **Every milestone ends playable at a URL.** Prefer small, shippable steps.

## Scope

The in/out-of-scope lists in `docs/decisions.md` are the contract. New feature ideas go to a parking lot, not into code, until milestone 5 is done. Out of scope: multiplayer, classes/skill trees, town/quests/story, persistent characters.
