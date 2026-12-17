# Isometric renderer: plan

Dec 16, 2026 · Milestone 3b in `docs/decisions.md`

Goal: draw the same game in a 2:1 isometric view using the Kenney tiles and the painted sprites. The simulation (`src/sim/`) does not change at all: same grid, same commands, same tests.

## What the code does today

All drawing and picking live in two files.

| Concern | Where | How |
| --- | --- | --- |
| Projection | `src/render/renderer.ts`, `TILE = 32` | Grid to screen is `x * TILE, y * TILE`; the scene container is scaled so `VIEW_TILES` (15) tiles fit the shorter side of the screen |
| Camera | `placeCamera()` | Centres on the hero, clamped so it never shows past the map edge |
| Drawing order | `createRenderer()` | Three `Graphics` layers added in a fixed order: `map`, `items`, `units`. Nothing overlaps in top-down, so no sorting |
| Fog and torch | `drawMap()`, `drawItems()`, `drawUnits()` | Per tile: lit (`isLit`) bright, `explored` dim, never seen not drawn. Monsters only when lit. Keys and exit when explored |
| Mouse picking | `toWorld()` in the renderer, used in `src/main.ts` | Inverse of the scene transform, divided by `TILE`, gives a fractional grid point. `main.ts` then calls the sim's `unitAt(world, p)`: a monster there means `attack`, otherwise `move` |
| Feel constants | Top of `renderer.ts` | `TILE`, `VIEW_TILES`, `COLOR`. There is no config file yet |

The contract between `main.ts` and the renderer is small: `createRenderer(app, seed)` returns `{ draw(world), toWorld(screenPoint) }`. The isometric renderer keeps that contract, which is what makes the switch and the rollback cheap.

## The art, measured

From the real files, not the pack's description:

- All 288 Kenney files (72 pieces × 4 rotations) are 256 × 512 px palette PNGs with transparency. Kenney's own Tiled sample in the download uses an isometric grid of `tilewidth="256" tileheight="128"`, so the projection is 2:1 and one grid cell is 256 × 128 px at native size.
- Every piece shares one frame. The floor's top-face diamond spans x 0–255 and y 364–492, so the **cell centre sits at (128, 428)** in every image, anchor `(0.5, 0.836)`. The 20 px below that is the slab's thickness.
- Wall pieces are thin: each one stands on **one edge** of its cell, not the whole cell. Pixel bounds give this provisional rotation map (to confirm in the debug view, step 4):

  | Piece suffix | Edge of the cell | On screen |
  | --- | --- | --- |
  | `_N` | +y | lower-left (SW) |
  | `_W` | +x | lower-right (SE) |
  | `_E` | −x | upper-left (NW) |
  | `_S` | −y | upper-right (NE) |

  Corners stand on two adjacent edges: `stoneWallCorner_N` is +x and +y (the corner nearest the camera), `_S` is −x and −y, `_E` is −x and +y, `_W` is −y and +x.
- Sprites are tightly cropped, so their feet are the bottom-centre of the image: anchor `(0.5, 1)`. Sizes: hero 176 × 256, skeleton 174 × 256, zombie 139 × 234, bat 181 × 153, spider 185 × 133, slime 145 × 106.
- Correction to the brief: the original download (`~/Downloads/kenney_isometric-miniature-dungeon/`) has a `Characters/Male` folder with an animated 8-direction character (idle, run, pickup). It was not copied into `assets/`. It is a fallback if the painted hero clashes with the tiles.
- The pack's `License.txt` has been copied from the original download into `assets/kenney_isometric-miniature-dungeon/` (byte-identical to the copy in the zip), so the path in `assets/CREDITS.md` is now correct. It names the pack "Dungeon Pack (2.3)", Kenney's internal name; the licence is CC0.

## Game concepts used below

- **Isometric projection.** The grid stays square in the simulation; only drawing changes. Moving +1 in x goes down-right on screen, +1 in y goes down-left. A 2:1 projection means a tile is twice as wide as it is tall on screen.
- **Depth sorting (painter's algorithm).** In top-down nothing overlaps. In isometric, tall things overlap things behind them, so we draw back to front. "Further back" is a smaller `x + y`.
- **Anchor.** The point of an image that is placed at the object's position. For a creature it is the feet, so it stands on the floor rather than floating over its centre.
- **Picking.** Turning a click on the screen back into a grid position: the inverse of the projection.

## The design

### 1. A pure `iso` module

`src/render/iso.ts`, no PixiJS import, so it runs in Vitest like the sim code:

```ts
gridToScreen(p: Vec): Vec   // { x: (p.x - p.y) * TILE_W / 2, y: (p.x + p.y) * TILE_H / 2 }
screenToGrid(s: Vec): Vec   // { x: s.y / TILE_H + s.x / TILE_W, y: s.y / TILE_H - s.x / TILE_W }
```

Both work on fractional points, because move commands and `unitAt` already use fractional tile coordinates. Screen units here are scene pixels; the camera's zoom is the scene's scale, as today.

Tile size goes in a new `src/render/config.ts` (there is no config file yet): `TILE_W = 256`, `TILE_H = 128`, plus the constants that move out of `renderer.ts` (`VIEW_TILES`, fog tints, shadow alpha).

Tests (`src/render/iso.test.ts`): round trip `screenToGrid(gridToScreen(p)) ≈ p` over every cell of an 80 × 60 map plus fractional points; a few fixed values (`(1,0) → (128, 64)`, `(0,1) → (−128, 64)`). The existing sim tests and `boundary.test.ts` must pass unchanged.

### 2. Depth sorting

- Floors go in their own container at the bottom. They never overlap anything, so they are never sorted.
- Everything that stands up goes in one sorted container (`sortableChildren`), with `zIndex = depth`:
  - creature or key: `pos.x + pos.y` (the feet);
  - wall pieces: they stand on edges of a floor cell, so a back edge sorts at `x + y + 0.5` (behind anything in the cell) and a front edge at `x + y + 1.5` (in front of it); columns sort at their vertex;
  - the exit stairs: the centre of the exit cell.
- Tie-break: a stable order by kind (wall, item, creature) and then by unit id, folded into the `zIndex` so equal depths never flicker between frames.

A creature (radius 0.3) inside floor cell (x, y) has depth between `x + y + 0.6` and `x + y + 1.4`, so those wall depths are exact for creatures in the same cell; a test pins that. Known approximation: a creature diagonal to an outward wall corner.

### 3. Tile selection

`src/render/tiles.ts`, pure, tested with `parseRoom` text maps the way the sim tests are:

```ts
type Dir = 'N' | 'E' | 'S' | 'W'
interface Piece { x: number; y: number; id: string; dir: Dir; depth: number }
function pickPieces(room: Room): Piece[]
```

Rules, per cell:

- Floor cell: one `floor` piece.
- Walls stand on the edges of **floor** cells that face a wall cell (changed Dec 17: they first stood in the wall cells, which left a step and a gap wherever two wall runs met). Pieces that meet at a room corner now share a cell and overlap cleanly, which is how the pack is built.
- Edges with the wall behind (−x, −y): full `wall`; both at once: `wallCorner` (the room's back corner).
- Edges with the wall in front (+x, +y): `wallHalf`, so they don't hide the hero; both at once: two half walls in the same cell.
- An outward wall corner (a wall block poking into the floor, e.g. at a corridor mouth) leaves a small square gap between its two slabs: a `column` on that vertex fills it. Where it joins two half walls, `columnHalf` is the same column squashed to half-wall height (`scaleY` in the manifest).
- Exit cell: floor plus `exit`, the spiral stairs (`stairsSpiral`), a whole-cell piece: the way up and out. The pack has no locked version, so the renderer draws the stairs dimmed while keys are missing and at full colour once all are held. `pickPieces` takes no exit state.

First minimal piece set, all from the pack: `floor` (stone), `wall` (stoneWall), `wallCorner` (stoneWallCorner), `wallHalf` (stoneWallHalf, measured: same edge-to-rotation map as the full walls), `exit` (stairsSpiral), plus `column` and `columnHalf` (stoneWallColumn) for outward corners. Doors, props and floor variety come later.

Tests: a straight wall facing the room, a room corner, a convex corner, a 1-tile wall with floor on both sides, a dead-end corridor, and the exit stairs. Each one checks the exact `id` and `dir`.

### 4. Camera, fog and torch

- Camera: centre the scene on `gridToScreen(hero.pos)`. The top-down edge clamp is dropped: the map is a diamond on screen, so a rectangle clamp doesn't fit, and black beyond the edge is fine in a dungeon. Zoom: `VIEW_TILES` tile widths across the shorter screen side.
- Fog: the same three states as today, shown with sprite tint instead of colour. Lit is `0xffffff`, explored is a dark blue-grey tint, never seen is `visible = false`. Monsters only when lit; keys and the exit when explored, as now.
- Torch: unchanged in the sim. A circle on the grid becomes an ellipse on screen, which is correct for isometric. The soft falloff stays parked for milestone 5.
- Culling: only cells near the hero are updated each frame. Sprites for the static map are built once per run.

### 5. Mouse picking

`toWorld(screen)` becomes `screenToGrid(scene.toLocal(screen))`, and `main.ts` keeps calling `unitAt`. One addition: in isometric a monster's body is drawn above its feet, so clicking its head would hit the floor behind it. The renderer gets `unitAt(screen)`, which checks the sprite bounds of visible units front to back. `main.ts` uses it first and falls back to the sim's `unitAt` on the ground point. The commands sent to the sim are the same `move` and `attack` as now.

### 6. Asset manifest

One JSON file, `src/content/assets.json` (content is data, rule 4). Code refers to ids only:

```json
{
  "tiles": {
    "floor":      { "file": "kenney_isometric-miniature-dungeon/stone_{dir}.png", "anchor": [0.5, 0.836] },
    "wall":       { "file": "kenney_isometric-miniature-dungeon/stoneWall_{dir}.png", "anchor": [0.5, 0.836] },
    "exit":       { "file": "kenney_isometric-miniature-dungeon/stairsSpiral_{dir}.png", "anchor": [0.5, 0.836] }
  },
  "sprites": {
    "hero":  { "file": "sprites/hero-knight-256.png", "anchor": [0.5, 1], "height": 0.75, "faces": "left" },
    "grunt": { "file": "sprites/monster-skeleton-256.png", "anchor": [0.5, 1], "height": 0.75, "faces": "left" }
  }
}
```

- Tiles draw at native scale (the grid is the art's grid), so they need no height. `{dir}` is replaced by N/E/S/W.
- Sprites get `height` in tile widths (a tuning value; full size would make the knight as tall as a wall) and `faces`, so the renderer knows when to flip.
- Loading: `import.meta.glob('/assets/**/*.png', { eager: true, query: '?url', import: 'default' })` maps files to URLs, and PixiJS `Assets.load` fetches only the ones the manifest names, before the first frame. Vite copies every matched PNG into `dist/` (about 5.6 MB), but the browser downloads only what is used.
- Every creature gets a soft oval shadow: a black ellipse, 2:1 like the floor, about 35 % alpha, drawn under the sprite in the same per-unit container (shadow, sprite, HP bar).
- Facing: the renderer remembers each unit's last screen x and flips the sprite when it moves left or right. That state lives in the renderer, not the sim.
- Test: every file the manifest names exists on disk, in all 4 rotations for tiles.

### Furnishing (added Dec 17)

- **Props block movement.** The generator places tables with chairs (a group: chairs on 1–4 sides, turned toward the table) and runs of barrels along room walls. A prop's tile is a wall to the sim, so pathing, collision and the connectivity test need no changes. Each group is kept only if every floor tile is still reachable from the hero, and never on a spawn, key or exit. Props are placed last, so existing seeds keep their layout. Settings: `props` in `dungeon.json`.
- **Variation is look only.** Worn stone tiles, blotches of dirt or planks, and aged or broken walls come from a hash of the seed and the cell in `tiles.ts`, so the same seed always looks the same. Settings: `decor.json`; a tile listed twice is picked twice as often.

### 7. Steps (one commit each, each runnable)

After every step: `npm test` and `npm run build` pass, and the game runs in the browser. Top-down stays the default until step 8, so reverting any one commit leaves a working game.

1. **Assets in git.** Commit `assets/` (with `License.txt`). No code.
2. **`iso` module and config.** `config.ts`, `iso.ts`, `iso.test.ts`. `renderer.ts` reads `TILE`/`VIEW_TILES` from config. No visible change.
3. **Manifest and loader.** `assets.json`, a small loader, the file-exists test. No visible change.
4. **Renderer switch and the map.** `?view=iso` in `main.ts` picks `src/render/iso-renderer.ts`: floors and plain walls only (no rotation rules yet), the camera, and `?debug=grid` drawing the diamond outline of each cell, to confirm the anchor and the rotation table by eye.
5. **Tile selection.** `tiles.ts` with tests; the iso renderer draws walls, corners, half walls and the exit stairs from it.
6. **Creatures.** Sprites at their feet, shadow, flip, HP bars, depth sorting with the sort tests. Keys are a drawn gold diamond on the floor until key art exists.
7. **Fog, torch and picking.** Tints, hiding, `toWorld` through `screenToGrid`, sprite hit-testing for monsters. A full run is now playable in `?view=iso`.
8. **Isometric becomes the default.** `?view=top` still works, for one commit, as the rollback path.
9. **Delete top-down.** Remove the old renderer and the switch; update `CLAUDE.md` (layout section, the 32 px note) and mark 3b done in `decisions.md`.

## Assumptions and open questions

Assumptions (I'll go ahead with these unless you say otherwise):

- `src/render/config.ts` is "the config file"; it does not exist yet, so step 2 creates it.
- Camera-facing walls are half walls. If that looks wrong, the fallback is full walls that fade when the hero is behind them, which needs a little per-frame logic.
- ~~The one monster type in `units.json` (`grunt`) is drawn as the skeleton.~~ Dec 17: units now have a `kind`, with five monster types and a sprite each (see the decision record in `decisions.md`).
- Bob, squash and hit flash are game feel, so they stay in milestone 5. This milestone has static sprites, the flip and the shadow.
- The milestone is named "3b" so milestones 4–6 and the references to them keep their numbers.

Answered (Dec 16):

1. **Exit:** the spiral stairs, for the feeling of getting out. Dimmed while locked.
2. **Fallback hero:** the pack's character is acceptable. Files in the original download: `Characters/Male/Male_<dir>_<anim><frame>.png`, directions `0`–`7`, animations `Idle0`, `Run0`–`Run9`, `Pickup0`–`Pickup9`, 256 × 512, same frame as the tiles. It is an unarmoured man, not a knight.
3. **Sprite size:** start at 0.75 tile widths and tune.
4. **Assets:** committed to git as they are.
