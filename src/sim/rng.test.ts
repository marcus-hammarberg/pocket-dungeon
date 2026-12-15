import { expect, it } from 'vitest'
import { createRng } from './rng'

it('same seed gives the same sequence, different seeds differ', () => {
  const draw = (seed: number) => {
    const rng = createRng(seed)
    return Array.from({ length: 10 }, () => rng.next())
  }
  expect(draw(42)).toEqual(draw(42))
  expect(draw(42)).not.toEqual(draw(43))
})

it('next() is in [0, 1) and int() covers its inclusive range', () => {
  const rng = createRng(7)
  const ints = new Set<number>()
  for (let i = 0; i < 1000; i++) {
    const n = rng.next()
    expect(n).toBeGreaterThanOrEqual(0)
    expect(n).toBeLessThan(1)
    ints.add(rng.int(3, 7))
  }
  expect([...ints].sort()).toEqual([3, 4, 5, 6, 7])
})
