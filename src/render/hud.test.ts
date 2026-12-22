import { describe, expect, it } from 'vitest'
import { beltStage } from './hud'

describe('beltStage', () => {
  it('steps at each 20% edge', () => {
    const at = (hp: number) => beltStage(hp, 100)
    expect([100, 81].map(at)).toEqual([0, 0])
    expect([80, 61].map(at)).toEqual([1, 1])
    expect([60, 41].map(at)).toEqual([2, 2])
    expect([40, 21].map(at)).toEqual([3, 3])
    expect([20, 1].map(at)).toEqual([4, 4])
  })
  it('is stage 4 at 0 or below', () => {
    expect(beltStage(0, 100)).toBe(4)
    expect(beltStage(-5, 100)).toBe(4)
  })
  it('uses the armour-raised max HP', () => {
    expect(beltStage(100, 100)).toBe(0)
    expect(beltStage(100, 125)).toBe(1) // 80%
    expect(beltStage(100, 200)).toBe(2) // 50%
  })
})
