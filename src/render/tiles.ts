import { isWall } from '../sim/room'
import type { Room } from '../sim/types'
import type { Dir, TileId } from './assets'

export interface Piece {
  /** The cell the piece is drawn on. */
  x: number
  y: number
  id: TileId
  dir: Dir
}

/**
 * Which Kenney pieces to draw where. Kenney walls are thin and stand on one edge of their cell,
 * so a wall cell gets one piece per side that faces floor. Rotation suffix per edge, measured
 * from the art and checked with ?debug=grid: +x → W, +y → N, −x → E, −y → S.
 * Walls with the floor in front of them (floor at +x or +y) are full height; walls between
 * the floor and the camera (floor at −x or −y) are half height so they don't hide the hero.
 */
export function pickPieces(room: Room): Piece[] {
  const pieces: Piece[] = []
  const exit = room.exit && { x: Math.floor(room.exit.x), y: Math.floor(room.exit.y) }
  for (let y = 0; y < room.height; y++) {
    for (let x = 0; x < room.width; x++) {
      if (!isWall(room, x, y)) {
        pieces.push({ x, y, id: 'floor', dir: 'N' })
        if (exit && exit.x === x && exit.y === y) pieces.push({ x, y, id: 'exit', dir: 'S' })
        continue
      }
      const px = !isWall(room, x + 1, y)
      const py = !isWall(room, x, y + 1)
      if (px && py) pieces.push({ x, y, id: 'wallCorner', dir: 'N' })
      else if (px) pieces.push({ x, y, id: 'wall', dir: 'W' })
      else if (py) pieces.push({ x, y, id: 'wall', dir: 'N' })
      if (!isWall(room, x - 1, y)) pieces.push({ x, y, id: 'wallHalf', dir: 'E' })
      if (!isWall(room, x, y - 1)) pieces.push({ x, y, id: 'wallHalf', dir: 'S' })
    }
  }
  return pieces
}
