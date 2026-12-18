import { describe, expect, it } from 'vitest'
import { parseRoom } from '../sim/room'
import type { Room } from '../sim/types'
import { pickPieces, type Decor } from './tiles'

/** The pieces on one cell, as "id dir", sorted so tests don't depend on order. */
function at(lines: string[], x: number, y: number): string[] {
  return at2(parseRoom(lines), x, y)
}
function at2(room: Room, x: number, y: number): string[] {
  return pickPieces(room)
    .filter((p) => p.x === x && p.y === y)
    .map((p) => `${p.id} ${p.dir}`)
    .sort()
}

// Grid +x is down-right on screen, +y is down-left. Walls stand on the edges of floor cells,
// so pieces that meet at a corner share a cell and overlap cleanly.
describe('pickPieces', () => {
  const ROOM = ['#####', '#H..#', '#...#', '#...#', '#####']

  it('puts only a floor piece in the middle of a room, and nothing on wall cells', () => {
    expect(at(ROOM, 2, 2)).toEqual(['floor N'])
    expect(at(ROOM, 0, 2)).toEqual([])
  })

  it('stands a full wall on edges with a wall behind (-x or -y)', () => {
    expect(at(ROOM, 1, 2)).toEqual(['floor N', 'wall E'])
    expect(at(ROOM, 2, 1)).toEqual(['floor N', 'wall S'])
  })

  it('stands a half wall on edges with a wall in front (+x or +y), so it does not hide the hero', () => {
    expect(at(ROOM, 3, 2)).toEqual(['floor N', 'wallHalf W'])
    expect(at(ROOM, 2, 3)).toEqual(['floor N', 'wallHalf N'])
  })

  it('uses the corner piece for the back corner and two half walls for the front corner', () => {
    expect(at(ROOM, 1, 1)).toEqual(['floor N', 'wallCorner S'])
    expect(at(ROOM, 3, 3)).toEqual(['floor N', 'wallHalf N', 'wallHalf W'])
    expect(at(ROOM, 3, 1)).toEqual(['floor N', 'wall S', 'wallHalf W'])
    expect(at(ROOM, 1, 3)).toEqual(['floor N', 'wall E', 'wallHalf N'])
  })

  it('fills the gap at an outward corner with a column on the floor cell diagonal to it', () => {
    // The wall at (2,2) pokes into the room; its four corners face floor cells (1,1), (3,1), (1,3), (3,3).
    const room = ['#####', '#H..#', '#.#.#', '#...#', '#####']
    expect(at(room, 3, 3)).toContain('column S') // the wall's bottom corner is this cell's top vertex
    expect(at(room, 1, 1)).toContain('columnHalf N')
    expect(at(room, 3, 1)).toContain('column E')
    expect(at(room, 1, 3)).toContain('column W')
    expect(at(ROOM, 2, 2)).not.toContainEqual(expect.stringMatching(/column/))
  })

  it('walls a one-tile corridor on both sides', () => {
    const room = ['#####', '#H..#', '#####']
    expect(at(room, 2, 1)).toEqual(['floor N', 'wall S', 'wallHalf N'])
  })

  it('draws a prop on its floor tile with no wall slabs around it, though the sim blocks it', () => {
    const room = parseRoom(['#####', '#...#', '#H.##', '#...#', '#####'])
    room.props.push({ x: 3, y: 2, kind: 'barrel', turn: 1 }) // the '#' at (3,2)
    expect(at2(room, 3, 2)).toEqual(['barrel E', 'floor N', 'wallHalf W']) // the real wall at (4,2) still gets one
    expect(at2(room, 2, 2)).toEqual(['floor N'])
  })

  it('draws a chest like a prop, closed, turned by the way it faces', () => {
    const room = parseRoom(['#####', '#...#', '#H.C#', '#...#', '#####'], { chests: { C: 'key' } })
    expect(room.chests[0].facing).toBe(2) // against the +x wall, facing -x
    expect(at2(room, 3, 2)).toEqual(['chestClosed S', 'floor N', 'wallHalf W'])
    expect(at2(room, 2, 2)).toEqual(['floor N'])
  })

  it('varies floors and walls by seed, the same way every time, using only the listed tiles', () => {
    const decor: Decor = {
      floor: { worn: { chance: 0.3, tiles: ['stoneUneven'] }, patches: { chance: 0.3, size: 2, fill: 1, materials: [['dirt']] } },
      wall: { chance: 0.5, tiles: ['stoneWallAged'] },
    }
    const room = parseRoom(['##########', '#H.......#', '#........#', '#........#', '#........#', '##########'])
    const ids = (seed: number) => pickPieces(room, seed, decor).map((p) => `${p.x},${p.y} ${p.id} ${p.dir}`)
    expect(ids(7)).toEqual(ids(7))
    expect(ids(7)).not.toEqual(ids(8))
    const used = new Set(pickPieces(room, 7, decor).map((p) => p.id))
    expect([...used].sort()).toEqual(['dirt', 'floor', 'stoneUneven', 'stoneWallAged', 'wall', 'wallCorner', 'wallHalf'])
  })

  it('marks every floor piece flat, worn and patched ones too, so keys and items draw on top of them', () => {
    const decor: Decor = {
      floor: { worn: { chance: 0.5, tiles: ['stoneUneven'] }, patches: { chance: 0.5, size: 2, fill: 1, materials: [['planks']] } },
      wall: { chance: 0, tiles: [] },
    }
    const room = parseRoom(['##########', '#H.......#', '#........#', '#........#', '#........#', '##########'])
    const pieces = pickPieces(room, 7, decor)
    const flatIds = new Set(pieces.filter((p) => p.flat).map((p) => p.id))
    expect([...flatIds].sort()).toEqual(['floor', 'planks', 'stoneUneven'])
    expect(pieces.filter((p) => p.id.startsWith('wall') && p.flat)).toEqual([])
  })

  it('puts the spiral stairs on the exit, on top of its floor', () => {
    const room = ['#####', '#...#', '#H.E#', '#...#', '#####']
    expect(at(room, 3, 2)).toEqual(['exit S', 'floor N', 'wallHalf W'])
  })
})
