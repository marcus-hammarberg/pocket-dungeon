# Pocket Dungeon: project decisions

Dec 11, 2026 · @Marcus Hammarberg

## Vision

Pocket Dungeon (working title) is a browser-based action RPG in the spirit of Diablo's first levels, built for 15 to 30 minutes of play. Every run is a freshly generated dungeon with the same goal: find 3 keys, reach the exit, open it.

The pull is the early-game loop: click to move, bash monsters, pick up loot, get stronger, before the game turns hard. It is *like* Diablo, not a copy of it: our own name, art, monsters and items.

It is also a learning project. The author knows web development well and is new to games, so the new skills are the game loop, procedural generation and game feel.

## Scope

One run is a single generated dungeon, roughly 15 minutes long, that a player can finish in one sitting.

**In scope**

- Procedurally generated dungeon, new every run (seeded, so a run can be replayed)
- Click-to-move and click-to-attack, with pathfinding
- Win condition: collect 3 keys, find the exit, open it
- About 5 monster types with simple chase-and-attack AI
- Loot drops with rarity tiers and random prefix/suffix modifiers
- Inventory, equipment slots and a few basic stats
- Playable with mouse and touch

**Out of scope for now**

- Multiplayer
- Multiple character classes or a skill tree
- Town, quests, story, or a persistent character between runs
- Original Diablo assets, names or characters

## Decisions

We build for the browser in TypeScript, so the game runs from a URL on desktop and phone and uses the stack the author already knows.

| Area | Decision | Why |
| --- | --- | --- |
| Platform | Browser, shipped as a static site | Playable from a URL; a 15-minute run fits a phone in a spare moment |
| Language | TypeScript | Existing expertise; the new learning is game design, not syntax |
| Build tool | Vite | Fast dev loop, zero-config static output |
| Rendering | PixiJS (2D) | Mature, fast, small; Three.js with a fixed camera stays a fallback |
| View | Top-down 2D, not true isometric | Isometric needs 8-direction sprites with consistent angles, the hardest thing to source or generate |
| Art | Free CC0 packs first (e.g. Kenney), AI-generated pixel art to fill gaps | The author is not an artist; placeholders are acceptable until the loop is fun |
| Audio | Free libraries (Kenney, Freesound) | Hit sounds carry most of the feel; no composing needed |
| Input | Mouse and touch click-to-move | Matches the genre and works on a phone |
| Multiplayer | None | Lockstep networking is the hardest part of the original; out of scope |
| Language experiments | Lua and Godot parked | Switching engine costs speed, and speed keeps a side project alive |

## Controls

The controls follow the original Diablo (1996), which is played almost entirely with the mouse. These are genre conventions, so borrowing them is fine; our name, art and content stay our own. Touch maps a tap to a left-click.

| Input | Action | Status |
| --- | --- | --- |
| Left-click on ground | Walk there | Done (milestone 1) |
| Left-click on monster | Walk over and attack it | Done (milestone 1) |
| Hold left button / finger | Keep moving or attacking toward the cursor | Not started |
| Shift + left-click | Attack on the spot without moving | Not started |
| 1–8 | Drink the potion in that belt slot | With loot (milestone 4) |
| I, C, Tab | Inventory, character screen, map | With the screens they open |

Keyboard movement (WASD or arrows) is left out: the original has none. It is parked, not rejected; a key would only send a "move in this direction" command each tick, without touching the simulation.

## Architecture principles

The game logic must run without a screen, so it can be tested like any other code and the art can change without touching it.

1. **Simulation is separate from rendering.** The simulation advances in fixed ticks and knows nothing about PixiJS. The renderer only reads its state and draws it.
2. **Deterministic by seed.** One seed drives dungeon layout, monster placement and loot. The same seed gives the same run, which makes bugs reproducible and enables daily-seed challenges later.
3. **Content is data.** Monsters, items, modifiers and loot tables live in JSON files, not code. Balancing is a data edit.
4. **Assets are replaceable.** Every sprite and sound is referenced by id through one manifest (monster id, item id, tile id mapped to a file). Placeholders ship first and get swapped without code changes.
5. **Test the simulation, not the pixels.** Unit tests cover dungeon connectivity (keys and exit always reachable), loot generation and combat rules.
6. **Small changes, deployed often.** Every milestone below ends in something playable at a URL.

## Milestones

Each milestone ends with something playable, so we can stop or change direction after any of them. Effort assumes AI-assisted development in evenings and weekends.

1. **Walking skeleton (about a weekend).** Vite and TypeScript project, PixiJS canvas, a hero that click-moves around a hand-made room with placeholder art, one monster that chases and can be killed. Done when: you can walk up to a monster and kill it in the browser.
2. **Generated dungeon (a few evenings).** Seeded room-and-corridor generator, A\* pathfinding, fog and a torch-radius light. Done when: every seed produces a connected map.
3. **The goal loop (a few evenings).** 3 keys placed in the dungeon, a locked exit, win and lose screens. Done when: a run can be won and restarted.
4. **Loot (a few evenings).** Item drops with rarity and prefix/suffix modifiers, inventory grid, equipment slots, stats that change combat. Done when: a better sword visibly kills faster.
5. **Content and feel (open-ended, time-boxed).** About 5 monster types, sound effects, hit feedback, balance pass for a 15-minute run, touch controls. Done when: a stranger can play a full run on a phone.
6. **Ship.** Static deploy to a public URL.

## Parking lot

Ideas that are wanted but wait for a later milestone. Nothing here gets built before its milestone.

| Idea | When |
| --- | --- |
| Sound and a visual flash when a key is picked up or the exit opens | Milestone 5 (game feel) |

## Risks and open questions

| Risk | Mitigation |
| --- | --- |
| Scope creep: every game idea grows | The scope list above is the contract; new ideas go to a parking lot until milestone 5 is done |
| Art style drifts between AI-generated sprites | Start from one CC0 pack; generate only what it lacks, with one fixed prompt style |
| Combat feels flat | Budget time for hit feedback and sound in milestone 5; it matters more than extra monsters |
| Dungeon generator makes unwinnable maps | Automated connectivity test on many seeds in milestone 2 |
| Side project stalls | Every milestone is shippable, so stopping early still leaves a playable game |

**Open questions**

- [ ] Final name for the game
- [ ] Which art pack to start from (check licences before use)
- [ ] Dark gothic tone, or a lighter and funnier look
- [ ] Where to host: GitHub Pages, Netlify or similar
