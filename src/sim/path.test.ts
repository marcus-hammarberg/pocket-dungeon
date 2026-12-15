import { describe, expect, it } from 'vitest'
import { findPath } from './path'
import { isWall, parseRoom } from './room'

const OPEN = parseRoom(['#######', '#H....#', '#.....#', '#######'])
const PILLAR = parseRoom(['#######', '#.....#', '#H.#..#', '#..#..#', '#.....#', '#######'])

describe('findPath', () => {
  it('walks straight across open floor and ends exactly on the target', () => {
    const path = findPath(OPEN, { x: 1.5, y: 1.5 }, { x: 5.2, y: 1.7 })!
    expect(path).toHaveLength(4)
    expect(path.at(-1)).toEqual({ x: 5.2, y: 1.7 })
  })

  it('goes around a pillar', () => {
    const path = findPath(PILLAR, { x: 1.5, y: 2.5 }, { x: 5.5, y: 2.5 })!
    expect(path.at(-1)).toEqual({ x: 5.5, y: 2.5 })
    expect(path.every((p) => !isWall(PILLAR, p.x, p.y))).toBe(true)
  })

  it('never cuts a wall corner diagonally', () => {
    const room = parseRoom(['####', '#H##', '#..#', '####'])
    expect(findPath(room, { x: 1.5, y: 1.5 }, { x: 2.5, y: 2.5 })).toEqual([
      { x: 1.5, y: 2.5 },
      { x: 2.5, y: 2.5 },
    ])
  })

  it('returns null for a wall target or an unreachable target', () => {
    expect(findPath(OPEN, { x: 1.5, y: 1.5 }, { x: 0.5, y: 0.5 })).toBeNull()
    const split = parseRoom(['#####', '#H#.#', '#####'])
    expect(findPath(split, { x: 1.5, y: 1.5 }, { x: 3.5, y: 1.5 })).toBeNull()
  })

  it('gives up on paths longer than maxCost', () => {
    expect(findPath(OPEN, { x: 1.5, y: 1.5 }, { x: 5.5, y: 1.5 }, 3)).toBeNull()
    expect(findPath(OPEN, { x: 1.5, y: 1.5 }, { x: 5.5, y: 1.5 }, 4)).not.toBeNull()
  })
})
