import { Assets, type Texture } from 'pixi.js'
import manifest from '../content/assets.json'

export type Dir = 'N' | 'E' | 'S' | 'W'
export const DIRS: Dir[] = ['N', 'E', 'S', 'W']
export type TileId = keyof typeof manifest.tiles
export type SpriteId = keyof typeof manifest.sprites

/** Every PNG under assets/, as file path (relative to assets/) → built URL. Only the ones the manifest names get downloaded. */
const urls = Object.fromEntries(
  Object.entries(
    import.meta.glob<string>('/assets/**/*.png', { eager: true, query: '?url', import: 'default' }),
  ).map(([path, url]) => [path.replace('/assets/', ''), url]),
)

/** The files a manifest entry stands for: tiles come in 4 rotations, `{dir}` in the name. */
export function filesOf(file: string): string[] {
  return file.includes('{dir}') ? DIRS.map((d) => file.replace('{dir}', d)) : [file]
}

/** The built URL of a sprite by manifest id, for HTML (the belt screen); undefined if it has none. */
export function spriteUrl(id: string): string | undefined {
  const s = (manifest.sprites as Record<string, { file: string } | undefined>)[id]
  return s && urls[s.file]
}

/** The built URL of an HTML UI image by manifest id (`ui` section: the belt); undefined if unknown. */
export function uiUrl(id: string): string | undefined {
  const u = (manifest.ui as Record<string, { file: string } | undefined>)[id]
  return u && urls[u.file]
}

export interface TileArt {
  textures: Record<Dir, Texture>
  anchor: [number, number]
  /** Vertical squash, for a piece the pack only has in a taller version. The image bottom stays put. */
  scaleY: number
}
export interface SpriteArt {
  texture: Texture
  anchor: [number, number]
  /** Display height in tile widths. */
  height: number
  faces: 'left' | 'right'
}
export interface Art {
  tiles: Record<TileId, TileArt>
  sprites: Record<SpriteId, SpriteArt>
}

/** Loads every texture the manifest names. Call once before the first frame. */
export async function loadArt(): Promise<Art> {
  const load = (file: string): Promise<Texture> => {
    const url = urls[file]
    if (!url) throw new Error(`assets.json names a missing file: assets/${file}`)
    return Assets.load(url)
  }
  const tiles = {} as Record<TileId, TileArt>
  for (const [id, t] of Object.entries(manifest.tiles)) {
    const textures = await Promise.all(filesOf(t.file).map(load))
    const scaleY = 'scaleY' in t ? t.scaleY : 1
    tiles[id as TileId] = {
      textures: Object.fromEntries(DIRS.map((d, i) => [d, textures[i]])) as Record<Dir, Texture>,
      // Move the anchor so that, once squashed, the image bottom (the floor line) lands where it did unscaled.
      anchor: [t.anchor[0], 1 - (1 - t.anchor[1]) / scaleY],
      scaleY,
    }
  }
  const sprites = {} as Record<SpriteId, SpriteArt>
  for (const [id, s] of Object.entries(manifest.sprites)) {
    sprites[id as SpriteId] = {
      texture: await load(s.file),
      anchor: s.anchor as [number, number],
      height: s.height,
      faces: s.faces as 'left' | 'right',
    }
  }
  return { tiles, sprites }
}
