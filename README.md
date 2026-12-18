# Pocket Dungeon

A small browser action RPG. Every run is a freshly generated dungeon, 15 to 30 minutes long: find the 3 keys, reach the exit, open it.

**Play:** https://marcus-hammarberg.github.io/pocket-dungeon/

Works with mouse or touch, on desktop and phone.

## How to play

- **Click or tap** the floor to walk, a monster to attack it, a chest to open it.
- The keys are in chests. Loot drops from monsters and loot chests; better weapons are equipped automatically.
- **I** (or the bag button) opens your bag to equip or drop gear. The game pauses while it is open.

Every run comes from a seed in the URL. Share `?seed=1234` and someone else gets the same dungeon, monsters and loot. `?level=test` plays a small hand-made level that shows everything in about 30 seconds.

## Development

Needs a current Node.js LTS.

```sh
npm install
npm run dev     # dev server with hot reload
npm test        # all tests (Vitest)
npm run build   # type-check and build the static site into dist/
```

TypeScript, Vite and PixiJS. The simulation (`src/sim/`) runs in fixed 60 Hz ticks and is kept apart from the renderer (`src/render/`), so it can be tested headless and stays deterministic by seed. Monsters, items and dungeon settings are data in `src/content/`. Design decisions and the roadmap are in [`docs/decisions.md`](docs/decisions.md).

Every push to `main` is tested, built and deployed to GitHub Pages by [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml).

## Licence

The code is under the [MIT licence](LICENSE). The art is not covered by it: see [`assets/CREDITS.md`](assets/CREDITS.md) for where each piece comes from and its terms.
