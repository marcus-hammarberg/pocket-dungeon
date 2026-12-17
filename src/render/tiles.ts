import { isWall } from '../sim/room'
import type { Room } from '../sim/types'
import type { Dir, TileId } from './assets'

export interface Piece {
  /** The cell the piece is drawn on. */
  x: number
  y: number
  id: TileId
  dir: Dir
  /** Ground depth (x + y) of the point the piece is sorted by. */
  depth: number
}

/**
 * Which Kenney pieces to draw where. Kenney walls are thin slabs on one edge of a cell, so they
 * stand on the edges of floor cells that face a wall: pieces meeting at a room corner then share
 * a cell and overlap cleanly. Rotation suffix per edge, measured from the art and checked with
 * ?debug=grid: −x → E, −y → S, +x → W, +y → N. Columns sit on a vertex: top S, bottom N, left E, right W;
 * the bottom one joins two half walls, so it is squashed to their height.
 *
 * Walls behind the floor (−x, −y) are full height; walls between the floor and the camera
 * (+x, +y) are half height so they don't hide the hero.
 */
export function pickPieces(room: Room): Piece[] {
  const pieces: Piece[] = []
  const exit = room.exit && { x: Math.floor(room.exit.x), y: Math.floor(room.exit.y) }
  for (let y = 0; y < room.height; y++) {
    for (let x = 0; x < room.width; x++) {
      if (isWall(room, x, y)) continue
      const d = x + y
      const add = (id: TileId, dir: Dir, depth: number) => pieces.push({ x, y, id, dir, depth })
      const wall = (dx: number, dy: number) => isWall(room, x + dx, y + dy)
      add('floor', 'N', d + 1)
      if (exit && exit.x === x && exit.y === y) add('exit', 'S', d + 1)

      // Back edges sort just behind anything standing in the cell; front edges just in front of it.
      if (wall(-1, 0) && wall(0, -1)) add('wallCorner', 'S', d + 0.5)
      else if (wall(-1, 0)) add('wall', 'E', d + 0.5)
      else if (wall(0, -1)) add('wall', 'S', d + 0.5)
      if (wall(1, 0)) add('wallHalf', 'W', d + 1.5)
      if (wall(0, 1)) add('wallHalf', 'N', d + 1.5)

      // An outward wall corner diagonal to this cell, with floor on both sides of it, leaves a
      // square gap where the two slabs meet: fill it with a column on the shared vertex.
      if (wall(-1, -1) && !wall(-1, 0) && !wall(0, -1)) add('column', 'S', d)
      if (wall(1, 1) && !wall(1, 0) && !wall(0, 1)) add('columnHalf', 'N', d + 2) // between two half walls
      if (wall(-1, 1) && !wall(-1, 0) && !wall(0, 1)) add('column', 'E', d + 1)
      if (wall(1, -1) && !wall(1, 0) && !wall(0, -1)) add('column', 'W', d + 1)
    }
  }
  return pieces
}
