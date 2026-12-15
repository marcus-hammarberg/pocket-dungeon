import { isWall } from './room'
import type { Room, Vec } from './types'

/** dx, dy, cost: 4 straight steps, then 4 diagonals. */
const STEPS: [number, number, number][] = [
  [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
  [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2],
]

/** Octile distance: the true walking cost between two tiles on an open 8-direction grid. */
function octile(ax: number, ay: number, bx: number, by: number): number {
  const dx = Math.abs(ax - bx)
  const dy = Math.abs(ay - by)
  return Math.max(dx, dy) + (Math.SQRT2 - 1) * Math.min(dx, dy)
}

/**
 * A* over the tile grid, 8 directions, never cutting a wall corner.
 * Returns waypoints (tile centres, the last one exactly `to`), excluding the start tile.
 * Returns null when `to` is a wall or can't be reached within `maxCost` tiles of walking.
 * ponytail: the open list is a linear scan. Switch to a binary heap if maps grow past ~150x150.
 */
export function findPath(room: Room, from: Vec, to: Vec, maxCost = Infinity): Vec[] | null {
  if (isWall(room, to.x, to.y) || isWall(room, from.x, from.y)) return null
  const W = room.width
  const gx = Math.floor(to.x)
  const gy = Math.floor(to.y)
  const start = Math.floor(from.y) * W + Math.floor(from.x)
  const goal = gy * W + gx
  const cost = new Map<number, number>([[start, 0]])
  const cameFrom = new Map<number, number>()
  const score = (i: number) => cost.get(i)! + octile(i % W, Math.floor(i / W), gx, gy)
  const open = [start]

  while (open.length > 0) {
    let best = 0
    for (let k = 1; k < open.length; k++) if (score(open[k]) < score(open[best])) best = k
    const cur = open[best]
    open[best] = open[open.length - 1]
    open.pop()

    if (cur === goal) {
      const path: Vec[] = [{ ...to }]
      for (let i = cameFrom.get(cur); i !== undefined && i !== start; i = cameFrom.get(i)) {
        path.push({ x: (i % W) + 0.5, y: Math.floor(i / W) + 0.5 })
      }
      return path.reverse()
    }

    const cx = cur % W
    const cy = Math.floor(cur / W)
    for (const [dx, dy, stepCost] of STEPS) {
      const nx = cx + dx
      const ny = cy + dy
      if (isWall(room, nx, ny)) continue
      if (dx !== 0 && dy !== 0 && (isWall(room, cx + dx, cy) || isWall(room, cx, cy + dy))) continue
      const next = ny * W + nx
      const nextCost = cost.get(cur)! + stepCost
      if (nextCost > maxCost || nextCost >= (cost.get(next) ?? Infinity)) continue
      cost.set(next, nextCost)
      cameFrom.set(next, cur)
      if (!open.includes(next)) open.push(next)
    }
  }
  return null
}
