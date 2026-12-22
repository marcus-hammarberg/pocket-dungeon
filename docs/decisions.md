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
| View | Isometric, 2:1 diamond projection (replaces top-down 2D) | The look we want; see the decision record below |
| Art | Environment: Kenney "Isometric Miniature Dungeon" (CC0). Hero and monsters: AI-generated painted sprites (Gemini, see `assets/CREDITS.md`). Keys, item icons and UI still need to be created | The author is not an artist. Check the AI tool's terms before any commercial use |
| Audio | Free libraries (Kenney, Freesound) | Hit sounds carry most of the feel; no composing needed |
| Input | Mouse and touch click-to-move; keyboard movement on a computer (milestone 5) | Click-to-move matches the genre and works on a phone; many players on a computer expect to move with the keys |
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
| 1–8 | Drink the potion in that belt slot | Milestone 5, if potions are needed at all |
| WASD or arrows | Walk in that direction while held | Milestone 5 |
| A key to attack or open (e.g. Space) | Attack the nearest monster in reach, or open a chest the hero faces | Milestone 5; which key and what it targets is decided when it is built |
| I, C, Tab | Inventory, character screen, map | With the screens they open |

Keyboard play is our own addition: the original has none, but on a computer it is wanted (decided Dec 21). It is input only: a held key sends a move order toward the neighbouring tile in that direction, the same kind of order a click gives, so the simulation and its rules stay as they are. Up on the screen is a diagonal in tile coordinates, so the keys map to screen directions, not grid axes. The mouse keeps working alongside the keys.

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

**3b. Isometric renderer (a few evenings).** Swap the top-down renderer for a 2:1 isometric one using the Kenney tiles and the painted sprites, behind a switch until it works. The simulation does not change. Done when: a full run plays in isometric view with walls, fog, the exit stairs and click-to-move working, and the top-down renderer is deleted. Plan: `docs/ISOMETRIC-PLAN.md`. **Done Dec 17, 2026.**

4. **Loot (a few evenings).** Item drops with rarity and prefix/suffix modifiers, inventory grid, equipment slots, stats that change combat. Done when: a better sword visibly kills faster. Split into three playable steps (see the decision record below):
   - **4a. Weapon drops.** Monsters drop weapons; walking over a better one equips it. No inventory screen. Done when: a test shows a sword kills a monster in fewer ticks than bare hands, and the smoke-test level shows the HUD weapon change.
   - **4b. Rarity and modifiers.** Rarity tiers and prefix/suffix modifiers on the base weapons. Grilled and settled Dec 17, 2026. **Done Dec 17, 2026.**
     - **Rolled items, not ids.** In 4a an item is only a content id: `MonsterSpawn.drop`, `FloorItem.item` and the hero's `weapon` all point at an `items.json` entry. A rolled item (base + rarity + modifiers) needs its own data, so those three must carry an item value instead of an id. It is still rolled at generation, in `rollDrops`, from the loot stream.
     - **Modifiers change weapon stats only:** damage and attack speed. "Better" for auto-equip stays damage per second, so 4c's inventory is not pulled forward. Modifiers on hero stats (hit points, speed, light radius) wait for 4c, where the player can choose.
     - **Three tiers; a tier means how many modifiers:** Plain (0 modifiers, 60%), Fine (1, prefix or suffix, 30%), Rare (2, prefix and suffix, 10%). Odds live in `items.json`. Tiers do not scale the numbers; add that only if Rare feels flat in play.
     - **Modifiers:** prefix flat damage +2 to +5 (`damage + n`); prefix percent damage +10% to +30% (`damage × (1 + p)`); suffix attack speed 10% to 25% faster (`attackCooldown × (1 − p)`). Applied in that order. Values are whole numbers or whole percents, rolled from the loot stream. Effective stats are computed once, when the item is made, and stored on it, so combat and `dps()` do not change. No negative modifiers.
     - **Names:** one fixed word per modifier, stored on the modifier entry: Honed (flat), Grim (percent), of Wasps (speed). For example "Honed Mace of Wasps"; a Plain item keeps its base name. The words avoid the original's affix names (Heavy, Sharp, Savage, of Speed, of Haste…).
     - **How rarity shows:** Plain white/steel, Fine green, Rare violet (gold stays for keys). The floor sliver is tinted by rarity with the lit/seen pair; the colours are a renderer constant. The weapon moves to its own HUD line, tinted, with name and effective numbers. No labels on floor items.
     - **Item shape:** `{ base, prefix?, suffix? }`, each modifier `{ id, value }`; rarity is derived from the count (0 Plain, 1 Fine, 2 Rare), never stored. One `makeItem(spec, content)` builds name, rarity and effective stats; `rollDrops`, `parseRoom` and tests all use it. Level JSON takes a string (a Plain item, so existing legends still work) or a spec object.
     - **Smoke-test level shows all three tiers:** the Plain dagger by the hero, a Fine Grim short sword from the spider, a Rare Honed Mace of Wasps from the zombie.
     - **Done when:** in `?level=test` the HUD weapon line goes white, green, violet within 30 seconds, and these tests pass: a Rare mace kills in fewer ticks than a Plain one; `makeItem` gives the expected name and stats for a fixed spec (honed 5 + wasps 20 on a mace: "Honed Mace of Wasps", 25 damage, 0.64 s); across 300 seeds every rolled value is in its range and all three tiers appear (no exact-odds check); the smoke level's zombie drop is that Rare mace. Existing loot tests stay green. Colours and HUD are checked by eye.
   - **4c. Inventory and slots.** Inventory, equipment slots, a screen to swap gear. Grilled and settled Dec 17, 2026. **Done Dec 18, 2026.**
     - **Two slots: weapon and armour.** Armour is a second item kind with one stat, `armour`, a percentage: 20 means hits do 20% less, capped at 60% so the hero always takes real damage. (Flat reduction was tried on paper and rejected: monsters hit for 1–4, so 3 armour made every hit 1 and left no room for tiers.) It uses the same tiers and prefix/suffix system, with its own modifiers; hero-stat modifiers (e.g. max HP) arrive here. Not the genre's full set (head, hands, rings, amulet, shield): too much content and UI for a 15-minute run.
     - **Armour bases:** Padded vest 10% (weight 4), Leather coat 20% (3), Chain shirt 30% (2). **Armour modifiers:** prefix Sturdy, +5% to +15% armour; suffix of the Bear, +10 to +25 max HP (the first hero-stat modifier). A Rare chain shirt tops out at 45%. A monster drops one item; weapon or armour is picked by weights in `items.json`.
     - **The bag is a list of 8 single slots, not a grid** (a grid of differently sized items is mostly drag-and-drop UI and fiddly on touch). It lives in the sim as `hero.bag: (Item | null)[]`. When it is full, a pickup does nothing: the item stays on the floor and the HUD says "Bag full".
     - **Two ways out of the bag**, both new `Command`s applied at the start of a tick: `equip` swaps the item with whatever is in its slot (the old one takes its bag slot, so no free slot is needed; allowed mid-fight, cooldown keeps running) and `drop` puts it on the floor under the hero. No destroying or selling. An item you dropped is not picked up again until you have left its tile.
     - **Smart pickup:** walking onto an item picks it up. A weapon with more damage per second than the one held is equipped at once, and the old one goes into the bag (onto the floor if the bag is full). Armour is only equipped automatically into an empty slot: armour % and max HP cannot be compared, so that is the player's choice. Everything else goes into the bag. The player never loses an item, and never has to open the bag to get stronger with a weapon.
     - **The bag screen** is an HTML overlay like the win and lose `<dialog>`: it reads `world.hero` and sends `equip` and `drop` commands, nothing else. The game pauses while it is open (`main.ts` stops stepping the sim; a phone player can't fight and read stats at once). Opened with I or a bag button in the corner for touch; Esc or the same button closes it. Equipped weapon and armour at the top (name in rarity colour, numbers), then the 8 bag slots with Equip and Drop buttons; empty slots are dimmed outlines. No comparison arrows yet.
     - **Potions and the 1–8 belt move to milestone 5.** 4c is big enough; regen already covers healing, and whether potions are needed at all is a balance question for milestone 5. Chests (4d) could be their source.
     - **Parking lot:** cursed modifiers move to milestone 5 (smart pickup equips by damage per second, so a curse on a weapon would barely bite; play 4c first). Hover names on floor items are dropped: with smart pickup you walk over everything anyway.
     - **Max HP from gear:** equipping raises max HP but not current HP (no healing by swapping); unequipping clamps current HP to the new maximum.
     - **Done when:** in `?level=test`, a Padded vest on the floor is worn at once (empty slot); a monster drops a Leather coat of the Bear, which goes into the bag; the bag opens with I or the button and pauses the game; equipping the coat changes the HUD; the dropped vest is not picked straight back up; the bag button works on a phone. Tests: armour % reduces a hit and caps at 60%; the max HP rule; smart pickup (better weapon equips and the old one goes to the bag, worse weapon to the bag, armour into an empty slot then to the bag, full bag leaves it on the floor, full bag with a better weapon drops the old one); `equip` swaps, `drop` is not re-picked until the hero leaves the tile, an empty or out-of-range slot is ignored; across seeds both kinds drop, armour values are in range, a weapon upgrade is still guaranteed; the smoke level has the vest and the coat. The overlay and the pause are checked by eye.
   - **4d. Chests.** Grilled and settled Dec 18, 2026. **Done Dec 18, 2026.**
     - **Every key is in a chest** (people hide keys). The 3 key chests go where the floor keys went: 3 rooms, never the start or exit room. Besides them, 2–3 loot chests (count in `dungeon.json`) in any room but the start room; a room may hold more than one chest. All chests look the same, so each is a gamble: key or loot. Key chests are placed first and always; a loot chest that finds no free wall spot is skipped. "Keys in chests" changes the goal loop: it is no longer "find 3 keys" but "find and open the right chests".
     - **Loot chests are never empty** and use the monster-drop odds: the same item roll as `rollDrops`, from the chests' own seed stream, so existing seeds keep their monster drops and the weapon-upgrade guarantee stands. Better chest odds, if wanted, are a milestone 5 balance change in data.
     - **One hit opens it.** Clicking a closed chest gives an `open` order: the hero walks into range like an attack and one swing opens it. No hit points; a chest is not a `Unit` and stays out of combat. Click order: monster, then chest, then move; the chest's sprite counts as well as its tile (a finger lands on the lid). A new order cancels the open. An open chest is no target: a click on it is a click on a wall.
     - **Contents land on the hero's tile**, so the existing pickup takes them the next tick: a key is taken, an item goes through smart pickup, a full bag leaves it on that tile. The hero's tile is floor and reachable by definition, so no separate spill tile is needed.
     - **Against a wall, facing into the room.** The tile in front is kept clear (no prop, no chest) and is where the hero stands to open it. Chests are placed before props and reserve their front tile, like spawn, keys and exit. Facing is worked out from the map (the chest faces its one open side), one function for the generator and `parseRoom`.
     - **An opened chest stays** as an open chest and keeps blocking its tile; the map never changes mid-run. Kenney's `chestClosed_*` and `chestOpen_*` (four facings, already in `assets/`) get manifest ids.
     - **Hand-made rooms:** the `parseRoom` legend gains `chests` (a letter to `"key"` or an item, string or spec). `K` stays a floor key for sim tests. The smoke-test level's 3 keys move into chests, plus a loot chest near the start holding a Fine chain shirt, sharing its room with a key chest.
     - **Done when:** in `?level=test`, the 3 keys are in chests and the level is still winnable; clicking a chest walks the hero up to it and one swing opens it; the key or item lands on the hero and is picked up (a full bag leaves the item on the floor); the open chest stays and blocks; a room with two chests holds one key and one loot item; tapping a chest's lid works on a phone. Tests: across 300 seeds with the shipped `dungeon.json`, 3 key chests, never in the start or exit room; 2–3 loot chests (fewer only when no wall spot is free), never in the start room; every chest against a wall, facing in, with a reachable front tile; existing seeds keep their monster drops. `open` in range opens the chest and gives up its contents; a chest cannot be opened twice; a move order cancels an open; an open chest blocks movement; `keysHeld` counts keys taken from chests. `parseRoom` reads the `chests` legend, works out facing, and rejects a chest with no single open side. `room.test.ts`: the smoke level is winnable through its chests. The swing and the sprites are checked by eye.
5. **Content and feel (open-ended, time-boxed).** About 5 monster types (done early, Dec 17: see below), sound effects, hit feedback, balance pass for a 15-minute run, touch controls. Done when: a stranger can play a full run on a phone.
   - **Too small on a phone** (seen by the author, Dec 21; **done Dec 21, 2026**, checked on a phone with `MIN_TILE_PX` at 80). The camera fits `ISO_VIEW_TILES` (8) tile widths across the shorter side of the screen, so a phone gets about 50 px per tile and the hero, monsters and chests are hard to see and tap. Plan: landscape only on phones. On a small upright touch screen (`(orientation: portrait) and (pointer: coarse) and (max-width: 700px)`) a "Turn your phone sideways to play" text screen covers the game and pauses it like the bag does. A minimum tile size, `MIN_TILE_PX = 80` in `config.ts` (tuned on a real phone), applied by `cameraScale` in `iso.ts` with a unit test. Draw at device pixel density, capped at 2x, so it stays sharp. HUD and bag fixed only if they don't fit a short screen. The orientation lock API is left out because iPhone Safari can't do it. No Missing assets row: the text is the final design. Renderer and input only; the sim doesn't change. Done when, checked by eye on a phone: upright shows the screen and pauses, sideways is bigger and sharp, and `?level=test` is playable to the end. Pinch zoom stays parked.
   - **5a. The belt: HUD in the game's style** (grilled and settled Dec 22, 2026; see the decision record "the belt replaces the bag"). The 8-slot bag becomes a belt along the bottom of the screen with 3 carry pouches, the equipped weapon in a sheath, a key ring with 3 hooks and armour as a shield badge; the belt itself shows HP by breaking in 5 stages. Built in code with drawn placeholders first; painted pieces only if the placeholders prove the idea. Steps: (1) rename bag → belt, no behaviour change; (2) `beltSlots: 3` on the hero in `units.json`; (3) the belt overlay and the camera offset; (4) the 5 break stages; (5) the belt screen restyled, with the exact HP; (6) one more floor item in `?level=test`; (7) an image prompt per painted piece. Done when: in `?level=test` on a landscape phone, the belt is always in view and never covers the hero, the pouches fill and a fourth pickup stays on the floor with "Belt full", taking damage walks the belt through its stages and regen mends it, tapping the belt opens the paused belt screen, the keys hang on the ring; no plain-text stat lines are left. Tests: `beltSlots` sets the belt length; the stage for a given HP and max HP; existing pickup, equip and drop tests pass with "belt".
   - **Keyboard play on a computer** (wanted by the author, Dec 21). WASD or arrows move while held (diagonals with two keys), and one key attacks or opens, so a full run can be played without the mouse. See Controls above. Input only (`main.ts`); a test covers the key-to-direction mapping. Done when: a run in `?level=test` can be won with the keyboard alone.
6. **Ship.** Static deploy to a public URL.

## Parking lot

Ideas that are wanted but wait for a later milestone. Nothing here gets built before its milestone.

| Idea | When |
| --- | --- |
| Sound and a visual flash when a key is picked up or the exit opens | Milestone 5 (game feel) |
| Monster behaviour per type, beyond chase-and-attack: e.g. bats that flit and dodge, slimes that split in two when killed, spiders that lunge, zombies that keep coming after losing aggro. Needs AI per kind in the sim, not just data, so check it against "simple chase-and-attack" in the scope first | Milestone 5 at the earliest |
| Negative ("cursed") modifiers, e.g. a rusty weapon that hits harder but slower, or armour with −10 max HP | Milestone 5, after playing 4c |
| Modifier words that grow with the rolled value (Honed, Keen, Razor) | After 4b, data only |
| Comparison arrows in the bag ("+10% armour vs equipped") | After 4c, if comparing by eye is too hard |
| Pinch or wheel zoom, chosen by the player | Milestone 5, if the fixed phone zoom isn't enough |
| Armour shown as metal plates riveted onto the belt strap (more plates, better armour) instead of the shield badge | After 5a, if the belt gets painted art |
| Start and end screens (title, goal line, Play; run stats, seed, play again), animations, sound effects | Milestone 5, after 5a (see the plan for 5b–5d) |

## Missing assets

Things in the game that still draw as placeholders. Each gets a manifest id in `assets.json` when its art lands, so the swap needs no code change.

| Asset | Placeholder now | Needed for |
| --- | --- | --- |
| Armour on the floor | Oval drawn in code (`iso-renderer.ts`, `drawFloor`), tinted by rarity; the same for every armour | Milestone 4c |
| Armour icons: padded vest, leather coat, chain shirt | The name as text, in the HUD and the bag screen | Milestone 4c (inventory) |
| Bag screen: panel, bag button (touch), bag cells, weapon and armour slot frames | Plain HTML `<dialog>` and buttons (`index.html`, `bag-screen.ts`) | Milestone 5 (feel) |
| Empty-slot silhouettes (a weapon outline, an armour outline) | Dimmed text: "Empty", "Bare hands", "No armour" | Milestone 4c |
| Rarity frame or glow behind an icon (Plain, Fine, Rare) | The item name in its rarity colour (`RARITY_COLOR`, now in `config.ts`) | Milestone 4c |
| Hero wearing armour | The painted hero sprite never changes; armour does not show on the hero | Not planned; one sprite per armour would be a lot of art |
| HUD | Plain text lines (`hud.ts`): seed, HP and keys; the weapon, tinted by rarity; from 4c also the armour and a "Bag full" message. Wants HP and armour bars, small weapon and armour icons, a styled message | Milestone 5 (feel) |
| Rarity look (Plain, Fine, Rare) | Colour constants in code (`config.ts`, `RARITY_COLOR`): steel, green, violet | Milestone 5 (feel) |
| Win and lose screen | Plain HTML `<dialog>` in `index.html` | Milestone 5 (feel) |
| Item flying out of an opened chest | None: the key or item just appears on the hero (`world.ts`, the `open` order) | Milestone 5 (feel) |
| Sound effects: hit, monster death, key pickup, exit opening, chest opening, weapon and armour pickup, equip, inventory open and close, a hit soaked by armour | None; the game is silent. Source: Kenney or Freesound (see Audio above) | Milestone 5 (feel) |

## Decision records

### Dec 16, 2026: isometric view replaces top-down 2D

**Decision.** Draw the dungeon in a 2:1 isometric projection: Kenney tiles for the environment, painted sprites for the hero and monsters.

**Why.**

- It is the look we want for the game.
- The painted sprites are already drawn at a three-quarter angle that fits an isometric floor. We flip one static sprite for left and right instead of sourcing 8 directions, which was the reason we chose top-down at first.
- The simulation is separate from rendering, so only the renderer and pointer picking change. Grid, pathing, combat and tests stay as they are.

**Consequences.**

- Depth sorting: things further back are drawn first, so walls and creatures overlap correctly.
- Click-to-tile picking needs the inverse projection (screen to grid). A click on a tall sprite has to count as a click on that monster.
- Sprites are anchored at their feet, not their centre.
- Wall pieces have to be chosen per tile with the right rotation (N/E/S/W) for walls, corners and the exit stairs.
- Walls in front of the hero can hide them.
- There is a style gap between the clean Kenney tiles and the painted sprites (see risks).

### Dec 17, 2026: five monster types ahead of loot

**Decision.** Pull the monster types forward from milestone 5, before loot (milestone 4): skeleton, zombie, spider, bat and slime.

**Why.** The sprites already existed, and with the isometric view and furnished rooms, one monster type was what made the dungeon feel empty. Types are data only (stats in `units.json`, spawn weights in `dungeon.json`, a sprite per kind in `assets.json`), so it is a small change.

**Consequences.** Every type uses the same chase-and-attack AI; they differ in hit points, speed, damage, attack rate, size and aggro range. Behaviour per type stays in the parking lot. Kinds are picked last in the generator, so existing seeds keep their maps, spawn points, keys and exit; only which monster stands on each spawn is new.

### Dec 17, 2026: loot in three steps, weapons first

**Decision.** Milestone 4 ships as 4a (weapon drops, auto-equip), 4b (rarity and modifiers) and 4c (inventory, slots). 4a:

- **Drops are rolled at generation, not on death.** Each `MonsterSpawn` carries its `drop` (an item id or none), rolled from its own stream (`createRng(seed ^ salt)`) so loot-table edits never shift maps. `step()` stays free of randomness.
- **A weapon replaces bare hands.** An item has `damage` and `attackCooldown`; equipped, they replace the hero's base numbers from `units.json` (which become bare hands). Combat reads them through one function; the shared stats object is never mutated.
- **Better means more damage per second** (`damage / attackCooldown`).
- **Content:** about 4 base weapons in `src/content/items.json` with a weighted loot list; `dropChance` per monster kind in `units.json`. Every seed has at least one weapon better than bare hands, and a test checks 2–4 drops per run across seeds.
- **Pickup copies the keys:** weapons lie in `World.items`. Walking onto one equips it only if better, and the old weapon drops on that tile. Worse ones stay on the floor.
- **Hand-made rooms:** `parseRoom` legend gains `items` (weapon on the floor) and `drops` (what a monster letter drops). The smoke-test level gets a dagger near the start and a zombie that drops a mace.

**Why.** Auto-equip tests whether loot feels good in one evening; an inventory grid is mostly UI work that tests nothing about the loop. Rolling at generation keeps "same seed, same run" true whatever order monsters die in, and makes loot testable without playing.

**Consequences.** Drops cannot depend on what happens in play (overkill, depth); none of that is in scope. Worse weapons are left behind until 4c adds an inventory.

### Dec 22, 2026: the belt replaces the bag

**Decision.** The HUD becomes the hero's belt, an HTML/CSS overlay across the bottom of the screen, always in view. It replaces both the text HUD and the 8-slot bag (4c). Left to right:

- **HP is the belt itself.** No bar: the strap breaks in 5 stages by percent of max HP: 100–81 intact, 80–61 scuffed, 60–41 cracked, 40–21 torn, 20–1 hanging by a thread (pulses). At 0 it snaps; that is death. It shakes once when it crosses into a worse stage, and regen mends it back up. The exact number ("HP 34 / 45") is only on the belt screen.
- **Armour** is a small shield badge with its %, at the HP end.
- **The weapon sheath** holds the equipped weapon; it is not a carry slot.
- **`beltSlots` pouches** (3, on the hero in `units.json`; the belt is built in code from the count). They hold any item; potions stay parked. Each pouch frame is tinted by the item's rarity.
- **The key ring** has 3 hooks: an empty hook per missing key, the key sprite on each held one. The empty hooks flash on "Exit locked".

Smart pickup does not change, except that the belt takes the leftovers: a better weapon is equipped and the old one goes to a pouch, armour is worn only into an empty slot, a full belt leaves the item on the floor and flashes "Belt full". Tapping anywhere on the belt (or I) opens the belt screen, which pauses the game as the bag screen did, with Equip and Drop. The corner bag button goes. The seed leaves the HUD for the start and end screens. The camera centres the hero a little above the middle so the belt never covers them. On a wide screen the belt is centred, at most about 720 px wide, and sized by screen height.

**Why.** A run is fast and short; three pouches force real choices without a stash to manage. A belt along the bottom is in thumb reach on a landscape phone, and it makes the HUD part of the world instead of text over it. A bar looked out of style next to painted sprites; a fraying belt shows danger in the game's own language, and 20% steps are enough mid-fight.

**Consequences.**

- `bag` is renamed `belt` everywhere (code, `<dialog>`, docs, tests) in one commit that changes no behaviour.
- With 3 slots "Belt full" happens often; the answer is to drop from the belt screen, not a swap prompt.
- Placeholders are drawn in code (CSS strap and frames, SVG cracks and key ring). The painted pieces, if the idea holds, get manifest ids: `belt-strap` (one 9-slice image that stretches to any slot count), `belt-damage-1..4` (overlays, not 5 full straps), `belt-pouch`, `belt-sheath`, `belt-keyring`, `belt-armour`. They must match the painted hero and weapon sprites.
- `?level=test` gets one more floor item near the start so the belt fills within 30 seconds.

## Risks and open questions

| Risk | Mitigation |
| --- | --- |
| Scope creep: every game idea grows | The scope list above is the contract; new ideas go to a parking lot until milestone 5 is done |
| Art style drifts between AI-generated sprites | Start from one CC0 pack; generate only what it lacks, with one fixed prompt style |
| Style gap: painted AI sprites look out of place on clean Kenney tiles | Soft shadow under every creature and a shared tint from the torch light; judge it in the browser early in the isometric milestone. Fallback: the pack's own 8-direction character for the hero |
| Combat feels flat | Budget time for hit feedback and sound in milestone 5; it matters more than extra monsters |
| Dungeon generator makes unwinnable maps | Automated connectivity test on many seeds in milestone 2 |
| Side project stalls | Every milestone is shippable, so stopping early still leaves a playable game |

**Open questions**

- [ ] Final name for the game
- [x] Which art pack to start from: Kenney "Isometric Miniature Dungeon" (CC0), see the Art row above
- [ ] Dark gothic tone, or a lighter and funnier look
- [x] Where to host: GitHub Pages, deployed by `.github/workflows/deploy.yml` (tests gate every deploy). Move to Netlify or Cloudflare Pages if per-branch preview URLs are needed; `dist/` is host-agnostic
- [ ] Props sometimes seem to block the way into a room in play (seen by the author, Dec 18), even though the generator keeps a prop only if all floor stays reachable. Look into it before chests add more blocking tiles: a doorway squeezed to one tile, a long detour, or an actual bug in the check?
