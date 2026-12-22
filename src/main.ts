import { Application } from 'pixi.js'
import dungeon from './content/dungeon.json'
import items from './content/items.json'
import units from './content/units.json'
import { loadArt } from './render/assets'
import { createBeltHud } from './render/belt-hud'
import { renderBelt } from './render/belt-screen'
import { createIsoRenderer } from './render/iso-renderer'
import testLevel from './content/test-level.json'
import { generateDungeon } from './sim/generate'
import { rollDrops } from './sim/loot'
import { parseRoom } from './sim/room'
import type { Command, World } from './sim/types'
import { TICKS_PER_SECOND, command, createWorld, keysHeld, keysTotal, step, unitAt } from './sim/world'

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
await app.init({ resizeTo: window, background: '#000000', antialias: true, resolution: Math.min(devicePixelRatio, 2), autoDensity: true })
document.body.appendChild(app.canvas)

// ?level=test plays the small hand-made level in src/content/test-level.json: a 30-second check of the whole game.
const testing = new URL(location.href).searchParams.get('level') === 'test'
const room = testing ? parseRoom(testLevel.tiles, testLevel) : generateDungeon(seed, dungeon).room
if (!testing) rollDrops(room, seed, units.hero, units.monsters, items)
const world = createWorld(room, units.hero, units.monsters, items)
// The belt HUD sits over the bottom of the screen; the camera keeps the hero above it.
const beltHud = createBeltHud(document.querySelector<HTMLElement>('#belt-hud')!, () => toggleBelt())
const renderer = createIsoRenderer(app, seed, await loadArt(), world, beltHud.height)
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

// The belt pauses the game while open. Its commands apply at once, which is the same as at the start of the next
// tick: no tick runs in between.
const belt = document.querySelector<HTMLDialogElement>('#belt')!
function showBelt(): void {
  renderBelt(belt, world, (c) => {
    command(world, c)
    showBelt()
  })
}
function toggleBelt(): void {
  if (belt.open) belt.close()
  else if (world.status === 'playing') {
    showBelt()
    belt.showModal()
  }
}
belt.querySelector('#belt-close')!.addEventListener('click', () => belt.close())
addEventListener('keydown', (e) => {
  if (e.key.toLowerCase() === 'i' && !e.repeat) toggleBelt() // Esc closes it too: the dialog does that itself
})

/** Shows the win or loss screen. The run time comes from sim ticks, not the clock. */
function showEnd(w: World): void {
  const secs = Math.floor(w.tick / TICKS_PER_SECOND)
  const time = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`
  const won = w.status === 'won'
  end.querySelector('h1')!.textContent = won ? 'You escaped!' : 'You died'
  end.querySelector('p')!.textContent = won
    ? `Time ${time} · Seed ${seed}`
    : `Keys found ${keysHeld(w)}/${keysTotal(w)} · Seed ${seed}`
  end.showModal()
}

// Pointer events cover mouse and touch alike.
app.stage.eventMode = 'static'
app.stage.hitArea = app.screen
app.stage.on('pointerdown', (e) => {
  const p = renderer.toWorld(e.global)
  // A click on a monster's body counts; otherwise the ground point decides. Then a closed chest, then a move.
  const spriteHit = renderer.monsterAt(e.global, world)
  const target = world.monsters.find((m) => m.id === spriteHit) ?? unitAt(world, p)
  const chestId = target ? undefined : renderer.chestAt(e.global, world)
  if (target) pending.push({ type: 'attack', targetId: target.id })
  else if (chestId !== undefined) pending.push({ type: 'open', chestId })
  else pending.push({ type: 'move', to: p })
})

// Same query as the "turn your phone" overlay in index.html: keep the two in step.
const portrait = matchMedia('(orientation: portrait) and (pointer: coarse) and (max-width: 700px)')
const paused = (): boolean => belt.open || portrait.matches

// Fixed timestep: the sim always advances in whole ticks, however fast the screen refreshes.
let acc = 0
app.ticker.add((ticker) => {
  // Paused: no time builds up, so closing the belt or turning the phone doesn't fast-forward.
  acc = paused() ? 0 : acc + Math.min(ticker.deltaMS, MAX_FRAME_MS)
  while (acc >= TICK_MS) {
    step(world, pending.splice(0))
    acc -= TICK_MS
  }
  renderer.draw(world)
  beltHud.update(world)
  if (world.status !== 'playing' && !end.open) showEnd(world)
})
