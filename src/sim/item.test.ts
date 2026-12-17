import { describe, expect, it } from 'vitest'
import items from '../content/items.json'
import { makeItem } from './item'

describe('makeItem', () => {
  it('a Plain item keeps its base name and numbers', () => {
    expect(makeItem({ base: 'mace' }, items)).toMatchObject({ name: 'Mace', rarity: 'plain', damage: 20, attackCooldown: 0.8 })
  })

  it('a Rare reads prefix, base, suffix and adds damage before speeding up the attack', () => {
    const item = makeItem({ base: 'mace', prefix: { id: 'honed', value: 5 }, suffix: { id: 'wasps', value: 20 } }, items)
    expect(item).toMatchObject({ name: 'Honed Mace of Wasps', rarity: 'rare', damage: 25, attackCooldown: 0.64 })
  })

  it('a Fine with percent damage scales the base damage', () => {
    const item = makeItem({ base: 'warAxe', prefix: { id: 'grim', value: 30 } }, items)
    expect(item).toMatchObject({ name: 'Grim War axe', rarity: 'fine', damage: 39, attackCooldown: 1 })
  })

  it('rejects an unknown base, an unknown modifier and a modifier in the wrong slot', () => {
    expect(() => makeItem({ base: 'spoon' }, items)).toThrow(/spoon/)
    expect(() => makeItem({ base: 'mace', prefix: { id: 'shiny', value: 1 } }, items)).toThrow(/shiny/)
    expect(() => makeItem({ base: 'mace', prefix: { id: 'wasps', value: 10 } }, items)).toThrow(/wasps/)
  })
})
