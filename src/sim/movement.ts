import { isWall } from './room'
import type { Room, Unit, Vec } from './types'

export function distance(a: Vec, b: Vec): number {
  return Math.hypot(a.x - b.x, a.y - b.y)
}

function blocked(room: Room, x: number, y: number, r: number): boolean {
  return isWall(room, x - r, y - r) || isWall(room, x + r, y - r) || isWall(room, x - r, y + r) || isWall(room, x + r, y + r)
}

/**
 * Moves `unit` up to `speed * dt` tiles straight toward `target`, resolving x and y
 * separately so it slides along walls. Returns true when done: arrived or made no progress.
 * ponytail: straight line, no pathfinding. A* replaces this in milestone 2.
 */
export function moveToward(unit: Unit, target: Vec, room: Room, dt: number): boolean {
  const dist = distance(unit.pos, target)
  if (dist < 1e-6) return true
  const stepLen = Math.min(unit.stats.speed * dt, dist)
  const nx = unit.pos.x + ((target.x - unit.pos.x) / dist) * stepLen
  const ny = unit.pos.y + ((target.y - unit.pos.y) / dist) * stepLen
  const { x: ox, y: oy } = unit.pos
  const r = unit.stats.radius
  if (!blocked(room, nx, unit.pos.y, r)) unit.pos.x = nx
  if (!blocked(room, unit.pos.x, ny, r)) unit.pos.y = ny
  const stuck = unit.pos.x === ox && unit.pos.y === oy
  return stuck || distance(unit.pos, target) < 1e-6
}
