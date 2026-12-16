import { describe, expect, it } from 'vitest'
import { RANK, depthKey, gridToScreen, screenToGrid } from './iso'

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

describe('depthKey', () => {
  // Wall cell (5,5), centre (5.5, 5.5). Creatures have radius 0.3, so they stand at least 0.3 from its sides.
  const wall = depthKey({ x: 5.5, y: 5.5 }, RANK.wall)

  it('draws a creature in front of a back wall (floor at +x or +y of the wall cell) after it', () => {
    expect(depthKey({ x: 6.3, y: 5.0 }, RANK.creature)).toBeGreaterThan(wall)
    expect(depthKey({ x: 5.0, y: 6.3 }, RANK.creature)).toBeGreaterThan(wall)
  })

  it('draws a creature behind a camera-facing wall (floor at -x or -y) before it', () => {
    expect(depthKey({ x: 4.7, y: 6.0 }, RANK.creature)).toBeLessThan(wall)
    expect(depthKey({ x: 6.0, y: 4.7 }, RANK.creature)).toBeLessThan(wall)
  })

  it('draws a creature standing on the exit stairs on top of them', () => {
    expect(depthKey({ x: 3.5, y: 3.5 }, RANK.creature)).toBeGreaterThan(depthKey({ x: 3.5, y: 3.5 }, RANK.exit))
  })
})
