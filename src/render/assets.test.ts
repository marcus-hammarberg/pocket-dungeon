import { expect, it } from 'vitest'
import manifest from '../content/assets.json'
import decor from '../content/decor.json'
import dungeon from '../content/dungeon.json'
import items from '../content/items.json'
import units from '../content/units.json'
import { filesOf } from './assets'

const onDisk = new Set(
  Object.keys(import.meta.glob('/assets/**/*.png')).map((p) => p.replace('/assets/', '')),
)

it('every file the asset manifest names exists, tiles in all 4 rotations', () => {
  const entries = [...Object.values(manifest.tiles), ...Object.values(manifest.sprites), ...Object.values(manifest.ui)]
  for (const { file } of entries) {
    for (const f of filesOf(file)) expect(onDisk.has(f), f).toBe(true)
  }
  for (const { file } of Object.values(manifest.tiles)) expect(filesOf(file)).toHaveLength(4)
})

it('every tile id that decor.json and the dungeon props name is in the manifest', () => {
  const { tables, barrels } = dungeon.props
  const ids = [
    ...decor.floor.worn.tiles,
    ...decor.floor.patches.materials.flat(),
    ...decor.wall.tiles,
    ...tables.kinds,
    'chair',
    ...barrels.kinds,
  ]
  for (const id of ids) expect(Object.keys(manifest.tiles), id).toContain(id)
})

it('every monster kind that spawns has stats and a sprite', () => {
  for (const kind of Object.keys(dungeon.monsters)) {
    expect(Object.keys(units.monsters), kind).toContain(kind)
    expect(Object.keys(manifest.sprites), kind).toContain(kind)
  }
})

it('every weapon base has a sprite, drawn on the floor', () => {
  for (const base of Object.keys(items.weapons)) expect(Object.keys(manifest.sprites), base).toContain(base)
})
