import { describe, expect, it } from 'vitest'
import { distance } from './movement'
import { parseRoom } from './room'
import { GRUNT, HERO, SWORD, run } from './test-fixtures'
import { makeItem } from './item'
import type { ArmourItem, ItemSpec, World } from './types'
import { atExit, beltFullHere, command, createWorld, isLit, keysHeld, maxHp, step, unitAt } from './world'

const OPEN = parseRoom(['##########', '#H.......#', '#........#', '##########'])
const FAR_MONSTER = parseRoom(['##########', '#H...M...#', '##########']) // 4 tiles apart, outside aggro 3
const NEAR_MONSTER = parseRoom(['#########', '#H.M....#', '#########']) // 2 tiles apart, inside aggro 3
const PILLAR = ['#######', '#.....#', '#H.#..#', '#..#..#', '#.....#', '#######']
const WALL = '#'.repeat(30)
const LONG = parseRoom([WALL, '#H' + '.'.repeat(27) + '#', WALL])
const DARK_MONSTER = parseRoom([WALL, '#H' + '.'.repeat(18) + 'M' + '.'.repeat(8) + '#', WALL]) // monster 19 tiles away

it('gives each monster the stats of its kind and rejects an unknown kind', () => {
  const room = parseRoom(['#####', '#HMM#', '#####'])
  room.monsterSpawns[1].kind = 'bat'
  const w = createWorld(room, HERO, { grunt: GRUNT, bat: { ...GRUNT, maxHp: 3 } })
  expect(w.monsters.map((m) => [m.kind, m.hp])).toEqual([['grunt', GRUNT.maxHp], ['bat', 3]])
  expect(w.hero.kind).toBe('hero')
  expect(() => createWorld(room, HERO, { grunt: GRUNT })).toThrow(/bat/)
})


it('sizes the hero belt from beltSlots', () => {
  const w = createWorld(parseRoom(['###', '#H#', '###']), { ...HERO, beltSlots: 3 }, {})
  expect(w.hero.belt).toEqual([null, null, null])
})
describe('hero movement', () => {
  it('walks to a clicked floor point and goes idle', () => {
    const w = createWorld(OPEN, HERO, { grunt: GRUNT })
    run(w, 180, [{ type: 'move', to: { x: 8.5, y: 2.5 } }])
    expect(w.hero.pos.x).toBeCloseTo(8.5)
    expect(w.hero.pos.y).toBeCloseTo(2.5)
    expect(w.hero.order.type).toBe('idle')
  })

  it('walks around a pillar instead of getting stuck', () => {
    const w = createWorld(parseRoom(PILLAR), HERO, { grunt: GRUNT })
    run(w, 180, [{ type: 'move', to: { x: 5.5, y: 2.5 } }])
    expect(w.hero.pos.x).toBeCloseTo(5.5)
    expect(w.hero.pos.y).toBeCloseTo(2.5)
    expect(w.hero.order.type).toBe('idle')
  })

  it('ignores a click on a wall', () => {
    const w = createWorld(OPEN, HERO, { grunt: GRUNT })
    run(w, 60, [{ type: 'move', to: { x: 0.5, y: 0.5 } }])
    expect(w.hero.pos).toEqual({ x: 1.5, y: 1.5 })
    expect(w.hero.order.type).toBe('idle')
  })
})

describe('monster AI and combat', () => {
  it('monster ignores a hero outside its aggro range', () => {
    const w = createWorld(FAR_MONSTER, HERO, { grunt: GRUNT })
    run(w, 60)
    expect(w.monsters[0].pos).toEqual({ x: 5.5, y: 1.5 })
  })

  it('monster chases and hits a hero inside its aggro range', () => {
    const w = createWorld(NEAR_MONSTER, HERO, { grunt: GRUNT })
    run(w, 120)
    expect(distance(w.monsters[0].pos, w.hero.pos)).toBeLessThanOrEqual(GRUNT.attackRange)
    expect(w.hero.hp).toBeLessThan(HERO.maxHp)
  })

  it('monster chases around a pillar', () => {
    const room = parseRoom(PILLAR.map((row, y) => (y === 2 ? '#H.#.M#' : row)))
    const w = createWorld(room, HERO, { grunt: { ...GRUNT, aggroRange: 5 } })
    run(w, 300)
    expect(w.hero.hp).toBeLessThan(HERO.maxHp)
  })

  it('a swarm spreads into a ring around the hero instead of stacking, and never pushes the hero', () => {
    const room = parseRoom(['#########', '#.......#', '#...H...#', '#.MM.MM.#', '#.......#', '#########'])
    const w = createWorld(room, { ...HERO, maxHp: 10_000 }, { grunt: { ...GRUNT, aggroRange: 6 } })
    run(w, 300)
    expect(w.hero.pos).toEqual({ x: 4.5, y: 2.5 })
    for (const a of w.monsters) {
      expect(distance(a.pos, w.hero.pos)).toBeLessThanOrEqual(GRUNT.attackRange + 0.3)
      for (const b of w.monsters) if (a !== b) expect(distance(a.pos, b.pos)).toBeGreaterThan(0.4)
    }
  })

  it('hero ordered to attack walks over and kills the monster', () => {
    const w = createWorld(FAR_MONSTER, HERO, { grunt: GRUNT })
    run(w, 240, [{ type: 'attack', targetId: w.monsters[0].id }])
    expect(w.monsters).toHaveLength(0)
    expect(w.hero.order.type).toBe('idle')
    expect(w.hero.hp).toBeGreaterThan(0)
  })

  it('hero death freezes the simulation', () => {
    const w = createWorld(NEAR_MONSTER, { ...HERO, maxHp: 5 }, { grunt: GRUNT })
    run(w, 120)
    expect(w.status).toBe('dead')
    const frozenAt = w.tick
    run(w, 10)
    expect(w.tick).toBe(frozenAt)
  })
})

describe('regeneration', () => {
  it('regains HP over time up to the maximum', () => {
    const w = createWorld(OPEN, { ...HERO, regen: 2 }, { grunt: GRUNT })
    w.hero.hp = 50
    run(w, 60)
    expect(w.hero.hp).toBeCloseTo(52)
    w.hero.hp = HERO.maxHp - 0.01
    run(w, 60)
    expect(w.hero.hp).toBe(HERO.maxHp)
  })
})

describe('torch and fog', () => {
  it('explores tiles inside the torch radius and remembers them', () => {
    const w = createWorld(LONG, HERO, { grunt: GRUNT })
    const explored = (x: number) => w.explored[LONG.width + x]
    expect(explored(5)).toBe(true)
    expect(explored(20)).toBe(false)
    run(w, 420, [{ type: 'move', to: { x: 25.5, y: 1.5 } }])
    expect(explored(20)).toBe(true)
    expect(explored(5)).toBe(true)
    expect(isLit(w, { x: 5.5, y: 1.5 })).toBe(false)
  })

  it('cannot click a monster hidden in the dark', () => {
    const w = createWorld(DARK_MONSTER, HERO, { grunt: GRUNT })
    expect(unitAt(w, { x: 20.5, y: 1.5 })).toBeUndefined()
  })
})

describe('unitAt', () => {
  it('finds a lit monster under the pointer, nothing on empty floor', () => {
    const w = createWorld(FAR_MONSTER, HERO, { grunt: GRUNT })
    expect(unitAt(w, { x: 5.6, y: 1.4 })?.id).toBe(w.monsters[0].id)
    expect(unitAt(w, { x: 3.5, y: 1.5 })).toBeUndefined()
  })
})

describe('keys and exit', () => {
  it('walking over a key picks it up, once', () => {
    const w = createWorld(parseRoom(['#######', '#HK...#', '#######']), HERO, { grunt: GRUNT })
    run(w, 120, [{ type: 'move', to: { x: 5.5, y: 1.5 } }])
    expect(w.keys).toEqual([])
    expect(keysHeld(w)).toBe(1)
    run(w, 120, [{ type: 'move', to: { x: 1.5, y: 1.5 } }])
    expect(keysHeld(w)).toBe(1)
  })

  it('the exit stays locked until the hero holds every key', () => {
    const w = createWorld(parseRoom(['#########', '#HKKE..K#', '#########']), HERO, { grunt: GRUNT })
    run(w, 120, [{ type: 'move', to: { x: 4.5, y: 1.5 } }])
    expect(atExit(w)).toBe(true)
    expect(keysHeld(w)).toBe(2)
    expect(w.status).toBe('playing')

    run(w, 120, [{ type: 'move', to: { x: 7.5, y: 1.5 } }])
    expect(keysHeld(w)).toBe(3)
    run(w, 120, [{ type: 'move', to: { x: 4.5, y: 1.5 } }])
    expect(w.status).toBe('won')
  })

  it('a won run is frozen', () => {
    const w = createWorld(parseRoom(['######', '#HE..#', '######']), HERO, { grunt: GRUNT })
    run(w, 60, [{ type: 'move', to: { x: 2.5, y: 1.5 } }])
    expect(w.status).toBe('won')
    const before = JSON.stringify(w)
    run(w, 60, [{ type: 'move', to: { x: 4.5, y: 1.5 } }])
    expect(JSON.stringify(w)).toBe(before)
  })

  it('dying on the tick the hero reaches the exit is a loss', () => {
    const room = parseRoom(['#####', '#HE.#', '#####'])
    const alive = createWorld(room, HERO, { grunt: GRUNT })
    alive.hero.pos = { x: 2.5, y: 1.5 }
    step(alive, [])
    expect(alive.status).toBe('won')

    const dying = createWorld(room, HERO, { grunt: GRUNT })
    dying.hero.pos = { x: 2.5, y: 1.5 }
    dying.hero.hp = 0
    step(dying, [])
    expect(dying.status).toBe('dead')
  })
})

it('same commands give the same world (deterministic)', () => {
  const play = () => {
    const w = createWorld(FAR_MONSTER, HERO, { grunt: GRUNT })
    run(w, 50, [{ type: 'move', to: { x: 3.2, y: 1.4 } }])
    run(w, 200, [{ type: 'attack', targetId: w.monsters[0].id }])
    step(w, [])
    return JSON.stringify(w)
  }
  expect(play()).toBe(play())
})

describe('loot', () => {
  const STILL_GRUNT = { grunt: { ...GRUNT, aggroRange: 0 } } // stands still, so only the hero's damage matters
  const MACE = { name: 'Mace', damage: 20, attackCooldown: 0.8 } // beats HERO's bare hands (10 per 0.5 s) a little
  const LOOT = {
    weapons: { sword: SWORD, mace: MACE },
    modifiers: {
      honed: { slot: 'prefix', word: 'Honed', effect: 'damage', min: 2, max: 5, weight: 1 },
      wasps: { slot: 'suffix', word: 'of Wasps', effect: 'speedPercent', min: 10, max: 25, weight: 1 },
    },
  }
  const floor = (w: World) => w.items.map((i) => [i.x, i.y, i.item.name])

  /** Ticks until the hero kills the grunt, walking over whatever lies on the tile in between. */
  function ticksToKill(row: string, item: string | ItemSpec = 'sword', grunt = STILL_GRUNT): number {
    const room = parseRoom(['######', row, '######'], { monsters: { M: 'grunt' }, items: { w: item } })
    const w = createWorld(room, HERO, grunt, LOOT)
    step(w, [{ type: 'attack', targetId: w.monsters[0].id }])
    while (w.monsters.length > 0 && w.tick < 600) step(w, [])
    return w.tick
  }

  it('a sword picked up on the way kills faster than bare hands', () => {
    expect(ticksToKill('#Hw.M#')).toBeLessThan(ticksToKill('#H..M#'))
  })

  it('a Rare mace kills faster than a Plain one', () => {
    const tough = { grunt: { ...STILL_GRUNT.grunt, maxHp: 100 } }
    const rare = { base: 'mace', prefix: { id: 'honed', value: 5 }, suffix: { id: 'wasps', value: 20 } }
    expect(ticksToKill('#Hw.M#', rare, tough)).toBeLessThan(ticksToKill('#Hw.M#', 'mace', tough))
  })

  it('a monster drops its item where it dies, and walking there picks it up', () => {
    const room = parseRoom(['######', '#H.M.#', '######'], { monsters: { M: 'grunt' }, drops: { M: 'sword' } })
    const w = createWorld(room, HERO, STILL_GRUNT, LOOT)
    run(w, 1, [{ type: 'attack', targetId: w.monsters[0].id }])
    expect(w.items).toEqual([])
    run(w, 300)
    expect(w.monsters).toEqual([])
    expect(floor(w)).toEqual([[3.5, 1.5, 'Sword']])
    run(w, 120, [{ type: 'move', to: { x: 3.5, y: 1.5 } }])
    expect(w.hero.weapon?.name).toBe('Sword')
  })

  it('rejects an item the content does not know', () => {
    const room = parseRoom(['####', '#Hw#', '####'], { items: { w: 'spoon' } })
    expect(() => createWorld(room, HERO, {}, LOOT)).toThrow(/spoon/)
  })
})

describe('gear and the belt', () => {
  const GEAR = {
    weapons: { sword: SWORD, mace: { name: 'Mace', damage: 20, attackCooldown: 0.8 }, stick: { name: 'Stick', damage: 11, attackCooldown: 0.5 } },
    armours: { vest: { name: 'Vest', armour: 30 }, coat: { name: 'Coat', armour: 20 }, slab: { name: 'Slab', armour: 90 } },
    modifiers: { bear: { slot: 'suffix', word: 'of the Bear', effect: 'maxHp', min: 10, max: 25, weight: 1 } },
  }
  const item = (spec: string | ItemSpec) => makeItem(typeof spec === 'string' ? { base: spec } : spec, GEAR)
  const BEAR_COAT = { base: 'coat', suffix: { id: 'bear', value: 20 } }
  const names = (w: World) => w.hero.belt.map((i) => i?.name ?? null)
  const floor = (w: World) => w.items.map((i) => i.item.name)
  /** A hero alone on a corridor, things lying under their feet. */
  function standingOn(...things: (string | ItemSpec)[]): World {
    const w = createWorld(parseRoom(['#####', '#H..#', '#####']), HERO, {}, GEAR)
    w.items = things.map((t) => ({ x: 1.5, y: 1.5, item: item(t) }))
    step(w, [])
    return w
  }

  describe('armour', () => {
    /** HP a hero wearing `armour` loses to one hit of 10 from an adjacent grunt. */
    function oneHit(armour?: string): number {
      const w = createWorld(parseRoom(['#####', '#HM.#', '#####']), HERO, { grunt: { ...GRUNT, damage: 10 } }, GEAR)
      if (armour) w.hero.armour = item(armour) as ArmourItem
      while (w.hero.hp === HERO.maxHp && w.tick < 300) step(w, []) // the grunt steps into range, then hits once
      return HERO.maxHp - w.hero.hp
    }

    it('takes a percentage off every hit, capped at 60%', () => {
      expect(oneHit()).toBe(10)
      expect(oneHit('vest')).toBeCloseTo(7)
      expect(oneHit('slab')).toBeCloseTo(4)
    })

    it('raises max HP but not current HP; taking it off clamps HP to the new maximum', () => {
      const w = standingOn(BEAR_COAT, 'vest')
      expect(w.hero.armour?.name).toBe('Coat of the Bear')
      expect([w.hero.hp, maxHp(w.hero)]).toEqual([100, 120])
      w.hero.hp = 115
      command(w, { type: 'equip', slot: 0 }) // the vest
      expect([w.hero.hp, maxHp(w.hero)]).toEqual([100, 100])
    })
  })

  describe('smart pickup', () => {
    it('equips a better weapon and stows the old one; stows a worse one', () => {
      const w = standingOn('mace')
      expect(w.hero.weapon?.name).toBe('Mace')
      w.items = [{ x: 1.5, y: 1.5, item: item('sword') }, { x: 1.5, y: 1.5, item: item('stick') }]
      step(w, [])
      expect(w.hero.weapon?.name).toBe('Sword')
      expect(names(w).slice(0, 3)).toEqual(['Mace', 'Stick', null])
      expect(w.items).toEqual([])
    })

    it('wears armour only into an empty slot, and stows the rest', () => {
      const w = standingOn('vest', 'coat')
      expect(w.hero.armour?.name).toBe('Vest')
      expect(names(w)[0]).toBe('Coat')
    })

    it('with a full belt, leaves things on the floor, but still takes a better weapon and drops the old one', () => {
      const w = standingOn('mace', 'vest', ...Array(8).fill('stick'), 'coat')
      expect(names(w)).toEqual(Array(8).fill('Stick'))
      expect(floor(w)).toEqual(['Coat'])
      expect(beltFullHere(w)).toBe(true)
      w.items.push({ x: 1.5, y: 1.5, item: item('sword') })
      step(w, [])
      expect(w.hero.weapon?.name).toBe('Sword')
      expect(floor(w).sort()).toEqual(['Coat', 'Mace'])
    })
  })

  describe('belt commands', () => {
    it('equip swaps the item with the one worn', () => {
      const w = standingOn('sword', 'mace')
      command(w, { type: 'equip', slot: 0 })
      expect(w.hero.weapon?.name).toBe('Mace')
      expect(names(w)[0]).toBe('Sword')
    })

    it('drop puts it under the hero, not picked up again until they leave the tile', () => {
      const w = standingOn('sword', 'mace')
      command(w, { type: 'drop', slot: 0 })
      run(w, 10)
      expect(floor(w)).toEqual(['Mace'])
      expect(names(w)[0]).toBe(null)
      run(w, 60, [{ type: 'move', to: { x: 3.5, y: 1.5 } }])
      run(w, 60, [{ type: 'move', to: { x: 1.5, y: 1.5 } }])
      expect(floor(w)).toEqual([])
      expect(names(w)[0]).toBe('Mace')
    })

    it('ignores an empty, out-of-range or broken slot', () => {
      const w = standingOn('sword', 'mace')
      const before = JSON.stringify(w)
      for (const slot of [1, -1, 8, 0.5, NaN]) {
        command(w, { type: 'equip', slot })
        command(w, { type: 'drop', slot })
      }
      expect(JSON.stringify(w)).toBe(before)
    })
  })
})

describe('chests', () => {
  const GEAR = { weapons: { sword: SWORD }, armours: { vest: { name: 'Vest', armour: 30 } } }
  // A chest against the top wall, facing down; the hero starts two tiles from its front tile.
  const tiles = ['#######', '#..c..#', '#H....#', '#....E#', '#######']
  function chestWorld(contents: string, more: Partial<World> = {}): World {
    const room = parseRoom(tiles, { chests: { c: contents } })
    return Object.assign(createWorld(room, HERO, {}, GEAR), more)
  }
  const open = { type: 'open', chestId: 0 } as const

  it('walks up to a chest, opens it with one swing and takes what was in it', () => {
    const w = chestWorld('sword')
    run(w, 120, [open])
    expect(w.chests[0].open).toBe(true)
    expect([Math.floor(w.hero.pos.x), Math.floor(w.hero.pos.y)]).toEqual([3, 2]) // on the chest's front tile
    expect(w.hero.weapon?.name).toBe('Sword')
    expect(w.items).toEqual([])
    expect(w.hero.order.type).toBe('idle')
  })

  it('opens from the front tile even when the hero reaches less than a tile', () => {
    const room = parseRoom(tiles, { chests: { c: 'sword' } })
    const w = createWorld(room, { ...HERO, attackRange: 0.5 }, {}, GEAR)
    run(w, 120, [open])
    expect(w.chests[0].open).toBe(true)
  })

  it('cannot be opened twice', () => {
    const w = chestWorld('sword')
    run(w, 120, [open])
    w.hero.weapon = null
    run(w, 120, [open])
    expect(w.hero.weapon).toBeNull()
    expect(w.items).toEqual([])
    expect(w.hero.order.type).toBe('idle')
  })

  it('a move order cancels an open', () => {
    const w = chestWorld('sword')
    run(w, 5, [open])
    run(w, 120, [{ type: 'move', to: { x: 1.5, y: 3.5 } }])
    expect(w.chests[0].open).toBe(false)
    expect(w.hero.weapon).toBeNull()
  })

  it('an open chest still blocks its tile', () => {
    const w = chestWorld('sword')
    run(w, 120, [open])
    const at = { ...w.hero.pos }
    run(w, 60, [{ type: 'move', to: { x: 3.5, y: 1.5 } }])
    expect(w.hero.pos).toEqual(at)
    expect(w.room.walls[1 * w.room.width + 3]).toBe(true)
  })

  it('keysHeld counts a key taken from a chest, and the exit opens with it', () => {
    const w = chestWorld('key')
    run(w, 120, [{ type: 'move', to: { x: 5.5, y: 3.5 } }])
    expect(atExit(w)).toBe(true)
    expect(w.status).toBe('playing')
    expect(keysHeld(w)).toBe(0)
    run(w, 120, [open])
    expect(keysHeld(w)).toBe(1)
    expect(w.keys).toEqual([])
    run(w, 120, [{ type: 'move', to: { x: 5.5, y: 3.5 } }])
    expect(w.status).toBe('won')
  })

  it('with a full belt, what was in it stays on the floor under the hero', () => {
    const vest = makeItem({ base: 'vest' }, GEAR) as ArmourItem
    const w = chestWorld('vest', {})
    w.hero.armour = vest
    w.hero.belt.fill(vest)
    run(w, 120, [open])
    expect(w.chests[0].open).toBe(true)
    expect(w.items.map((i) => [i.x, i.y, i.item.name])).toEqual([[3.5, 2.5, 'Vest']])
  })
})
