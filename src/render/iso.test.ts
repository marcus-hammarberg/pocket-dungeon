import { describe, expect, it } from 'vitest'
import { parseRoom } from '../sim/room'
import { MIN_TILE_PX, TILE_W } from './config'
import { RANK, cameraScale, depthKey, gridToScreen, screenToGrid } from './iso'
import { pickPieces } from './tiles'

it('projects grid axes to the 2:1 diamond', () => {
  expect(gridToScreen({ x: 0, y: 0 })).toEqual({ x: 0, y: 0 })
  expect(gridToScreen({ x: 1, y: 0 })).toEqual({ x: 128, y: 64 })
  expect(gridToScreen({ x: 0, y: 1 })).toEqual({ x: -128, y: 64 })
  expect(gridToScreen({ x: 1, y: 1 })).toEqual({ x: 0, y: 128 })
})

it('round-trips every cell of a full-size map, and fractional points', () => {
  const points = []
  for (let y = 0; y < 60; y++) for (let x = 0; x < 80; x++) points.push({ x, y }, { x: x + 0.37, y: y + 0.81 })
  for (const p of points) {
    const back = screenToGrid(gridToScreen(p))
    expect(back.x).toBeCloseTo(p.x, 9)
    expect(back.y).toBeCloseTo(p.y, 9)
  }
})

describe('depthKey with the depths pickPieces gives', () => {
  // Floor cell (1,1) of a 1-tile room: walls on all four edges. A creature (radius 0.3) inside it
  // stands anywhere from (1.3, 1.3) to (1.7, 1.7).
  const pieces = pickPieces(parseRoom(['###', '#H#', '###']))
  const key = (id: string, dir: string) => {
    const p = pieces.find((q) => q.id === id && q.dir === dir)!
    return depthKey(p.depth, RANK.wall)
  }
  const nearest = depthKey(1.3 + 1.3, RANK.creature)
  const farthest = depthKey(1.7 + 1.7, RANK.creature)

  it('draws a creature in front of the walls behind it', () => {
    expect(nearest).toBeGreaterThan(key('wallCorner', 'S'))
  })

  it('draws the half walls in front of the creature', () => {
    expect(farthest).toBeLessThan(key('wallHalf', 'W'))
    expect(farthest).toBeLessThan(key('wallHalf', 'N'))
  })

  it('draws a creature standing on the exit stairs on top of them', () => {
    expect(depthKey(7, RANK.creature)).toBeGreaterThan(depthKey(7, RANK.exit))
  })
})

describe('cameraScale', () => {
  it('keeps the 8-tile zoom on a laptop', () => {
    expect(cameraScale(1440, 800)).toBe(800 / (8 * 256))
  })
  it('gives a landscape phone exactly MIN_TILE_PX per tile', () => {
    expect(cameraScale(844, 390) * TILE_W).toBeCloseTo(MIN_TILE_PX, 9)
  })
  it('is never below either rule', () => {
    for (const [w, h] of [[1440, 800], [844, 390], [390, 844], [320, 200], [3000, 2000]]) {
      const s = cameraScale(w, h)
      expect(s).toBeGreaterThanOrEqual(Math.min(w, h) / (8 * TILE_W))
      expect(s * TILE_W).toBeGreaterThanOrEqual(MIN_TILE_PX)
    }
  })
})
