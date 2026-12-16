import { expect, it } from 'vitest'
import manifest from '../content/assets.json'
import { filesOf } from './assets'

const onDisk = new Set(
  Object.keys(import.meta.glob('/assets/**/*.png')).map((p) => p.replace('/assets/', '')),
)

it('every file the asset manifest names exists, tiles in all 4 rotations', () => {
  const entries = [...Object.values(manifest.tiles), ...Object.values(manifest.sprites)]
  for (const { file } of entries) {
    for (const f of filesOf(file)) expect(onDisk.has(f), f).toBe(true)
  }
  for (const { file } of Object.values(manifest.tiles)) expect(filesOf(file)).toHaveLength(4)
})
