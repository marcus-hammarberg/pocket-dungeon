import { describe, expect, it } from 'vitest'
import { GRUNT, HERO, run } from './test-fixtures'
import { distance } from './movement'
import { createWorld, step, unitAt } from './world'

const OPEN = ['##########', '#H.......#', '#........#', '##########']
const FAR_MONSTER = ['##########', '#H...M...#', '##########'] // 4 tiles apart, outside aggro 3
const NEAR_MONSTER = ['#########', '#H.M....#', '#########'] // 2 tiles apart, inside aggro 3

describe('hero movement', () => {
  it('walks to a clicked floor point and goes idle', () => {
    const w = createWorld(OPEN, HERO, GRUNT)
    run(w, 120, [{ type: 'move', to: { x: 8.5, y: 2.5 } }])
    expect(w.hero.pos.x).toBeCloseTo(8.5)
    expect(w.hero.pos.y).toBeCloseTo(2.5)
    expect(w.hero.order.type).toBe('idle')
  })

  it('stops at walls and gives up when stuck', () => {
    const w = createWorld(OPEN, HERO, GRUNT)
    run(w, 300, [{ type: 'move', to: { x: 20, y: 1.5 } }])
    expect(w.hero.pos.x).toBeGreaterThan(8.5)
    expect(w.hero.pos.x + HERO.radius).toBeLessThan(9)
    expect(w.hero.order.type).toBe('idle')
  })
})

describe('monster AI and combat', () => {
  it('monster ignores a hero outside its aggro range', () => {
    const w = createWorld(FAR_MONSTER, HERO, GRUNT)
    run(w, 60)
    expect(w.monsters[0].pos).toEqual({ x: 5.5, y: 1.5 })
  })

  it('monster chases and hits a hero inside its aggro range', () => {
    const w = createWorld(NEAR_MONSTER, HERO, GRUNT)
    run(w, 120)
    expect(distance(w.monsters[0].pos, w.hero.pos)).toBeLessThanOrEqual(GRUNT.attackRange)
    expect(w.hero.hp).toBeLessThan(HERO.maxHp)
  })

  it('hero ordered to attack walks over and kills the monster', () => {
    const w = createWorld(FAR_MONSTER, HERO, GRUNT)
    run(w, 240, [{ type: 'attack', targetId: w.monsters[0].id }])
    expect(w.monsters).toHaveLength(0)
    expect(w.hero.order.type).toBe('idle')
    expect(w.hero.hp).toBeGreaterThan(0)
  })

  it('hero death freezes the simulation', () => {
    const w = createWorld(NEAR_MONSTER, { ...HERO, maxHp: 5 }, GRUNT)
    run(w, 120)
    expect(w.status).toBe('dead')
    const frozenAt = w.tick
    run(w, 10)
    expect(w.tick).toBe(frozenAt)
  })
})

describe('unitAt', () => {
  it('finds a monster under the pointer, nothing on empty floor', () => {
    const w = createWorld(FAR_MONSTER, HERO, GRUNT)
    expect(unitAt(w, { x: 5.6, y: 1.4 })?.id).toBe(w.monsters[0].id)
    expect(unitAt(w, { x: 3.5, y: 1.5 })).toBeUndefined()
  })
})

it('same commands give the same world (deterministic)', () => {
  const play = () => {
    const w = createWorld(FAR_MONSTER, HERO, GRUNT)
    run(w, 50, [{ type: 'move', to: { x: 3.2, y: 1.4 } }])
    run(w, 200, [{ type: 'attack', targetId: w.monsters[0].id }])
    step(w, [])
    return JSON.stringify(w)
  }
  expect(play()).toBe(play())
})
