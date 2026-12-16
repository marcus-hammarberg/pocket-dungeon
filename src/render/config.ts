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
