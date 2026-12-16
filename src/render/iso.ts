import type { Vec } from '../sim/types'
import { TILE_H, TILE_W } from './config'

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
