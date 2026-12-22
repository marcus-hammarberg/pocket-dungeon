import type { Rarity } from '../sim/types'

/** Rendering and feel constants. Sim units are tiles; these turn them into pixels. */

/** Isometric cell size in source pixels: the Kenney pack's grid (its Tiled sample uses 256 × 128). */
export const TILE_W = 256
export const TILE_H = 128
/** Isometric zoom: how many tile widths fit across the shorter side of the screen. */
export const ISO_VIEW_TILES = 8
/** Smallest on-screen width of a tile in CSS px; tune on a real phone. */
export const MIN_TILE_PX = 80

/** Creature shadow: a black oval at the feet, this opaque. */
export const SHADOW_ALPHA = 0.35
/** HP bar above a creature's head; width in tile widths, the rest in source pixels. */
export const HP_BAR = { width: 0.35, height: 14, gap: 24 }

/** Placeholder rarity colours: floor items, HUD lines and the belt screen. Gold is kept for keys. */
export const RARITY_COLOR: Record<Rarity, { lit: number; seen: number }> = {
  plain: { lit: 0xc8d0d8, seen: 0x4a5058 },
  fine: { lit: 0x5fd35f, seen: 0x245224 },
  rare: { lit: 0xb57bff, seen: 0x43295f },
}
