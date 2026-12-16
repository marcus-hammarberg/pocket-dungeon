import { expect, it } from 'vitest'
import { gridToScreen, screenToGrid } from './iso'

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
