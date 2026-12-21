import type { Vec } from '../sim/types'
import { ISO_VIEW_TILES, MIN_TILE_PX, TILE_H, TILE_W } from './config'

/**
 * 2:1 isometric projection. Grid +x goes down-right on screen, +y goes down-left.
 * Works on fractional points; screen units are scene pixels (the camera zoom is the scene's scale).
 */
export function gridToScreen(p: Vec): Vec {
  return { x: ((p.x - p.y) * TILE_W) / 2, y: ((p.x + p.y) * TILE_H) / 2 }
}

/** Inverse of gridToScreen: a point on the floor plane back to grid coordinates. */
export function screenToGrid(s: Vec): Vec {
  return { x: s.y / TILE_H + s.x / TILE_W, y: s.y / TILE_H - s.x / TILE_W }
}

/** What stands on a spot, for ties in draw order: walls, then the exit stairs, then creatures. */
export const RANK = { wall: 0, exit: 1, creature: 2 } as const

/**
 * Draw order (Pixi zIndex) for something standing at ground depth `x + y`: back to front
 * (painter's algorithm), then by rank. Equal keys keep insertion order (Pixi's sort is stable).
 * Wall pieces get their depth from pickPieces; creatures use their feet.
 */
export function depthKey(depth: number, rank: number): number {
  return Math.round(depth * 1000) * 4 + rank
}

/** Camera zoom: ISO_VIEW_TILES tile widths across the shorter side, but never smaller than MIN_TILE_PX per tile. */
export function cameraScale(width: number, height: number): number {
  return Math.max(Math.min(width, height) / (ISO_VIEW_TILES * TILE_W), MIN_TILE_PX / TILE_W)
}
