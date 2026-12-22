# Belt art prompts (milestone 5a, step 7)

Use these only if the code-drawn belt proves the idea. Each piece lands under its manifest id in `assets.json` (see the decision record "the belt replaces the bag" in `decisions.md`), so swapping in art needs no code change.

## Shared style (paste at the start of every prompt)

> Hand-painted fantasy game item, chunky cartoon proportions, soft dark brown outline, warm muted palette, worn brushed iron with brass trim, aged brown leather with visible stitching, soft light from the top left, subtle painted texture, no text, no background (transparent PNG), centred, matches a painted knight and painted weapons with brass fittings and leather grips.

Every piece is seen **straight on** (flat, front view), not at the three-quarter angle of the sprites: it sits on the screen, not on the floor. Paint at 2× the size listed (sharp on 2× screens).

## Pieces

**`belt-strap`, 1024 × 128 (9-slice).** A long horizontal leather belt strap, front view, filling the frame edge to edge. Thick dark-brown leather with stitched edges along top and bottom, a few small brass rivets spaced evenly. The left 128 px and right 128 px are the strap's ends (rounded, slightly thicker); the middle must repeat seamlessly when stretched sideways: no rivet or scuff that would show a seam. Intact, no damage.

**`belt-damage-1` … `belt-damage-4`, 1024 × 128 each (overlays, same 9-slice).** Transparent overlays drawn over the intact strap, same size and alignment.
1. Scuffed: light scratches and a few worn pale patches.
2. Cracked: dry cracks across the leather, two popped stitches.
3. Torn: a deep tear through half the strap height, frayed fibres, a missing rivet.
4. Hanging by a thread: the strap nearly split in two near the middle, held by a few threads and one stretched stitch.
Middle sections must still repeat, so keep the big tear inside the left or right end or make it repeat-safe.

**`belt-pouch`, 192 × 192.** A small square leather pouch, front view, with a flap and a brass buckle, opening facing the viewer, empty space in the middle where an item icon will sit on top. Leave the centre 60% calm (flat leather), so a weapon or armour icon reads over it. Neutral colour: the game tints its rim by rarity.

**`belt-sheath`, 384 × 192.** A horizontal leather scabbard loop with a brass mouth and tip, front view, sized to hold a one-handed weapon icon lying across it. Open centre.

**`belt-keyring`, 256 × 192.** A round iron key ring with three empty brass hooks hanging below it, front view. The hooks must be evenly spaced: the game hangs the existing painted key sprites on them.

**`belt-armour`, 128 × 128.** A small round iron shield badge with a brass rim, front view, flat centre where a number like "30%" is printed by the game.
