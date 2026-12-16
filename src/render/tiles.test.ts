import { describe, expect, it } from 'vitest'
import { parseRoom } from '../sim/room'
import { pickPieces } from './tiles'

/** The pieces on one cell, as "id dir", sorted so tests don't depend on order. */
function at(lines: string[], x: number, y: number): string[] {
  return pickPieces(parseRoom(lines))
    .filter((p) => p.x === x && p.y === y)
    .map((p) => `${p.id} ${p.dir}`)
    .sort()
}

// Grid +x is down-right on screen, +y is down-left. A wall cell gets a piece on each side that faces floor.
describe('pickPieces', () => {
  const ROOM = ['#####', '#H..#', '#...#', '#####']

  it('puts a floor piece on every floor cell and nothing on walls with no floor beside them', () => {
    expect(at(ROOM, 1, 1)).toEqual(['floor N'])
    expect(at(ROOM, 0, 0)).toEqual([])
  })

  it('gives back walls (floor at +x or +y) a full wall facing the floor', () => {
    expect(at(ROOM, 0, 2)).toEqual(['wall W']) // floor at +x
    expect(at(ROOM, 2, 0)).toEqual(['wall N']) // floor at +y
  })

  it('gives camera-facing walls (floor at -x or -y) a half wall, so they do not hide the hero', () => {
    expect(at(ROOM, 4, 2)).toEqual(['wallHalf E']) // floor at -x
    expect(at(ROOM, 2, 3)).toEqual(['wallHalf S']) // floor at -y
  })

  it('uses one corner piece for a wall block with floor at +x and +y', () => {
    // The wall at (1,1) pokes into the room from the top corner.
    const room = ['#####', '##..#', '#H..#', '#...#', '#####']
    expect(at(room, 1, 1)).toEqual(['wallCorner N'])
  })

  it('gives a one-tile wall with floor on both sides a piece on each side', () => {
    const room = ['#####', '#H#.#', '#####']
    expect(at(room, 2, 1)).toEqual(['wall W', 'wallHalf E'])
  })

  it('closes a dead-end corridor on all its sides', () => {
    const room = ['###', '#H#', '###']
    expect(at(room, 0, 1)).toEqual(['wall W'])
    expect(at(room, 1, 0)).toEqual(['wall N'])
    expect(at(room, 2, 1)).toEqual(['wallHalf E'])
    expect(at(room, 1, 2)).toEqual(['wallHalf S'])
  })

  it('puts the spiral stairs on the exit, on top of its floor', () => {
    const room = ['#####', '#H.E#', '#####']
    expect(at(room, 3, 1)).toEqual(['exit S', 'floor N'])
  })
})
