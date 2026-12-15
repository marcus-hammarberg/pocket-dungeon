import { Application } from 'pixi.js'
import dungeon from './content/dungeon.json'
import units from './content/units.json'
import { createRenderer } from './render/renderer'
import { generateDungeon } from './sim/generate'
import type { Command } from './sim/types'
import { TICKS_PER_SECOND, createWorld, step, unitAt } from './sim/world'

const TICK_MS = 1000 / TICKS_PER_SECOND
/** After a stalled or hidden tab, don't fast-forward minutes of game in one frame. */
const MAX_FRAME_MS = 250

/** The seed comes from ?seed= so a link replays the same dungeon. Without a valid one, pick one and put it in the URL. */
function readSeed(): number {
  const url = new URL(location.href)
  const raw = url.searchParams.get('seed') ?? ''
  if (/^\d{1,9}$/.test(raw)) return Number(raw)
  const seed = Math.floor(Math.random() * 1e9)
  url.searchParams.set('seed', String(seed))
  history.replaceState(null, '', url)
  return seed
}

const seed = readSeed()
const app = new Application()
await app.init({ resizeTo: window, background: '#000000', antialias: true })
document.body.appendChild(app.canvas)

const world = createWorld(generateDungeon(seed, dungeon).room, units.hero, units.grunt)
const renderer = createRenderer(app, seed)
const pending: Command[] = []

// Pointer events cover mouse and touch alike.
app.stage.eventMode = 'static'
app.stage.hitArea = app.screen
app.stage.on('pointerdown', (e) => {
  const p = renderer.toWorld(e.global)
  const target = unitAt(world, p)
  pending.push(target ? { type: 'attack', targetId: target.id } : { type: 'move', to: p })
})

// Fixed timestep: the sim always advances in whole ticks, however fast the screen refreshes.
let acc = 0
app.ticker.add((ticker) => {
  acc += Math.min(ticker.deltaMS, MAX_FRAME_MS)
  while (acc >= TICK_MS) {
    step(world, pending.splice(0))
    acc -= TICK_MS
  }
  renderer.draw(world)
})
