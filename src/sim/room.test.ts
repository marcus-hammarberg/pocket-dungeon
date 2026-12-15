import { describe, expect, it } from 'vitest'
import { isWall, parseRoom } from './room'

describe('parseRoom', () => {
  it('reads size, walls and spawns', () => {
    const room = parseRoom(['####', '#HM#', '####'])
    expect(room.width).toBe(4)
    expect(room.height).toBe(3)
    expect(room.heroSpawn).toEqual({ x: 1.5, y: 1.5 })
    expect(room.monsterSpawns).toEqual([{ x: 2.5, y: 1.5 }])
    expect(isWall(room, 0.5, 0.5)).toBe(true)
    expect(isWall(room, 1.9, 1.1)).toBe(false)
  })

  it('treats everything outside the room as wall', () => {
    const room = parseRoom(['H.'])
    expect(isWall(room, -0.1, 0)).toBe(true)
    expect(isWall(room, 2, 0)).toBe(true)
    expect(isWall(room, 0, 1)).toBe(true)
  })

  it('rejects ragged rows, unknown tiles and a missing hero spawn', () => {
    expect(() => parseRoom(['H..', '..'])).toThrow(/length/)
    expect(() => parseRoom(['H?'])).toThrow(/Unknown room tile/)
    expect(() => parseRoom(['..'])).toThrow(/hero spawn/)
  })
})
