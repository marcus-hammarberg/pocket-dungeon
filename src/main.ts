import { Application } from 'pixi.js'
import dungeon from './content/dungeon.json'
import units from './content/units.json'
import { loadArt } from './render/assets'
import { createIsoRenderer } from './render/iso-renderer'
import { createRenderer } from './render/renderer'
import testLevel from './content/test-level.json'
import { generateDungeon } from './sim/generate'
import { parseRoom } from './sim/room'
import type { Command, World } from './sim/types'
import { TICKS_PER_SECOND, createWorld, keysHeld, step, unitAt } from './sim/world'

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

// ?level=test plays the small hand-made level in src/content/test-level.json: a 30-second check of the whole game.
const testing = new URL(location.href).searchParams.get('level') === 'test'
const room = testing ? parseRoom(testLevel.tiles, testLevel) : generateDungeon(seed, dungeon).room
const world = createWorld(room, units.hero, units.monsters)
// Isometric is the default; ?view=top keeps the old top-down renderer for one more commit, as the rollback path.
const iso =
  new URL(location.href).searchParams.get('view') === 'top'
    ? undefined
    : createIsoRenderer(app, seed, await loadArt(), world)
const renderer = iso ?? createRenderer(app, seed)
const pending: Command[] = []
const end = document.querySelector<HTMLDialogElement>('#end')!
// Escape would close the dialog and leave a frozen game behind it.
end.addEventListener('cancel', (e) => e.preventDefault())
end.querySelector('#again')!.addEventListener('click', () => location.reload())
end.querySelector('#new')!.addEventListener('click', () => {
  const url = new URL(location.href)
  url.searchParams.delete('seed') // readSeed picks a new one
  url.searchParams.delete('level')
  location.assign(url)
})

/** Shows the win or loss screen. The run time comes from sim ticks, not the clock. */
function showEnd(w: World): void {
  const secs = Math.floor(w.tick / TICKS_PER_SECOND)
  const time = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`
  const won = w.status === 'won'
  end.querySelector('h1')!.textContent = won ? 'You escaped!' : 'You died'
  end.querySelector('p')!.textContent = won
    ? `Time ${time} · Seed ${seed}`
    : `Keys found ${keysHeld(w)}/${w.room.keys.length} · Seed ${seed}`
  end.showModal()
}

// Pointer events cover mouse and touch alike.
app.stage.eventMode = 'static'
app.stage.hitArea = app.screen
app.stage.on('pointerdown', (e) => {
  const p = renderer.toWorld(e.global)
  // In isometric a click on a monster's body counts; otherwise (and in top-down) the ground point decides.
  const spriteHit = iso?.monsterAt(e.global, world)
  const target = world.monsters.find((m) => m.id === spriteHit) ?? unitAt(world, p)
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
  if (world.status !== 'playing' && !end.open) showEnd(world)
})
