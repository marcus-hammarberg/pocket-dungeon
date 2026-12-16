/** Rendering and feel constants. Sim units are tiles; these turn them into pixels. */

/** Top-down renderer: pixels per tile. */
export const TILE = 32
/** Top-down: how many tiles fit across the shorter side of the screen. */
export const VIEW_TILES = 15

/** Isometric cell size in source pixels: the Kenney pack's grid (its Tiled sample uses 256 × 128). */
export const TILE_W = 256
export const TILE_H = 128
/** Isometric zoom: how many tile widths fit across the shorter side of the screen. */
export const ISO_VIEW_TILES = 8

/** Creature shadow: a black oval at the feet, this opaque. */
export const SHADOW_ALPHA = 0.35
/** HP bar above a creature's head; width in tile widths, the rest in source pixels. */
export const HP_BAR = { width: 0.35, height: 14, gap: 24 }
