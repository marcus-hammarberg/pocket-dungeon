# Belt art prompts for Gemini (milestone 5a, step 7)

Generate the belt HUD pieces with Gemini (image generation). Each piece lands under its manifest id in `assets.json` (see the decision record "the belt replaces the bag" in `decisions.md`), so swapping in art needs no code change.

## How to use

1. Start a new Gemini chat and **attach three of our sprites as style references**: `assets/sprites/hero-knight-256.png`, `assets/sprites/weapon-mace-256.png`, `assets/sprites/key-1-256.png`.
2. Paste the **style block** once, then one **piece prompt** per message. Keep the chat going so the style stays consistent; if it drifts, re-attach the references.
3. Gemini can't make transparent PNGs: every prompt asks for a flat pure magenta (#FF00FF) background. Remove it afterwards (any background remover, or a magenta-keyed select in an image editor), save as PNG with transparency.
4. Save under `assets/sprites/belt/` with the file names below and tell Claude; it adds the manifest ids and swaps the CSS placeholders.

## Style block (paste first)

> I'm making UI pieces for a small fantasy browser game. Match the attached painted sprites exactly: hand-painted cartoon fantasy, chunky proportions, soft dark-brown outlines, warm muted palette, worn brushed iron with brass trim, aged brown leather with visible stitching, soft light from the top left, subtle painted texture. Every piece is seen straight on (flat front view, not angled), centred, no text, no letters, no numbers, no shadow on the ground, on a flat pure magenta #FF00FF background with nothing else in the image. I'll ask for one piece per message. Reply "ready" to this one.

## Piece prompts

**1. Strap, left end** → `strap-left.png`, aspect 1:1.
> The left end of a thick horizontal leather belt strap, front view. The strap runs off the right edge of the image, full height of the strap about 70% of the image height, vertically centred. Rounded, slightly thicker leather end on the left, stitched edges along top and bottom, one brass rivet. Intact, no damage.

**2. Strap, middle (repeating)** → `strap-middle.png`, aspect 1:1.
> A straight section of the same leather belt strap, same height and colour, running from the left edge to the right edge of the image so it tiles seamlessly side by side. Stitching along top and bottom only, even texture, no rivets, no marks near the left or right edges.

**3. Strap, right end** → `strap-right.png`, aspect 1:1.
> The right end of the same strap: strap comes in from the left edge, ends in a brass buckle and a short leather tip on the right. Same height, same stitching.

**4–7. Damaged middles** → `strap-middle-1.png` … `strap-middle-4.png`, aspect 1:1. One message each, same wording as prompt 2 plus:
> 1: lightly scuffed: fine scratches and a few worn pale patches.
> 2: cracked: dry cracks across the leather and two popped stitches.
> 3: torn: a deep ragged tear through half the strap height in the middle, frayed fibres. Keep the left and right edges undamaged so it still tiles.
> 4: hanging by a thread: the strap nearly split in two in the middle, held together by a few threads and one stretched stitch. Keep the left and right edges undamaged.

**8. Pouch** → `pouch.png`, aspect 1:1.
> A small square leather belt pouch with a flap and a small brass buckle at the top, front view, filling about 85% of the image. The front of the pouch is a calm flat leather area, because an item icon will be drawn on top of it. Neutral brown, no colours.

**9. Weapon sheath** → `sheath.png`, aspect 16:9.
> A horizontal leather scabbard loop with a brass mouth on the left and a brass tip on the right, front view, filling the width. Empty and calm in the middle, because a weapon icon will lie across it.

**10. Key ring** → `keyring.png`, aspect 4:3.
> A round iron key ring at the top with three empty brass hooks hanging below it, evenly spaced, front view. No keys.

**11. Armour badge** → `armour.png`, aspect 1:1.
> A small iron heater shield with a brass rim, front view, filling about 85% of the image. A flat plain centre where the game prints a number. No emblem.

## When they're in

The art landed on Dec 23, 2026 as `assets/sprites/belt/*.png` (trimmed, transparent). The code uses three strap pieces plus one swapped middle for the current break stage, instead of the overlays first planned (`belt-damage-1..4`). Manifest ids are in the `ui` section of `assets.json` (`belt-strap-left`, `belt-strap-middle`, `belt-strap-right`, `belt-strap-middle-1..4`, `belt-pouch`, `belt-sheath`, `belt-keyring`, `belt-armour`).
