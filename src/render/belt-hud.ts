import type { Item, World } from '../sim/types'
import { beltFullHere, keysHeld, keysTotal, maxHp } from '../sim/world'
import { spriteUrl, uiUrl } from './assets'
import { RARITY_COLOR } from './config'
import { beltStage, exitLocked } from './hud'

const css = (color: number) => `#${color.toString(16).padStart(6, '0')}`

function el(tag: string, className: string, html?: string): HTMLElement {
  const e = document.createElement(tag)
  e.className = className
  if (html) e.innerHTML = html
  return e
}

function icon(id: string): HTMLImageElement | null {
  const url = spriteUrl(id)
  if (!url) return null
  const img = document.createElement('img')
  img.src = url
  img.alt = ''
  return img
}

/** A pouch's contents: the item's sprite if its base has one, else a short name (armour has no icons yet). */
function pouchContent(item: Item): Node {
  return icon(item.spec.base) ?? el('span', '', item.name)
}

/**
 * The belt along the bottom of the screen: an HTML/CSS overlay that replaces the text HUD. `update` is called every
 * frame but only touches the DOM when what is shown has changed (compared by a signature string).
 * `height()` is the belt's height in CSS px, kept by a ResizeObserver, for the camera offset.
 */
export function createBeltHud(root: HTMLElement, onOpen: () => void) {
  const strap = el('div', 'belt-strap')
  strap.setAttribute('role', 'button')
  strap.setAttribute('aria-label', 'Open the belt (I)')
  strap.addEventListener('click', onOpen)
  root.replaceChildren(strap)
  strap.dataset.stage = '0'
  let h = 0
  new ResizeObserver(() => (h = strap.offsetHeight)).observe(strap)
  const bg = el('div', 'belt-bg', '<div class="l"></div><div class="m"></div><div class="r"></div>')
  const gap = el('div', 'belt-gap')
  for (const [prop, id] of [['left', 'strap-left'], ['mid', 'strap-middle'], ['right', 'strap-right'], ['pouch', 'pouch'], ['sheath', 'sheath'], ['keyring', 'keyring'], ['armour', 'armour']])
    root.style.setProperty(`--belt-${prop}`, `url(${uiUrl(`belt-${id}`)})`)
  const gapUrls = [0, 1, 2, 3, 4].map((n) => uiUrl(n ? `belt-strap-middle-${n}` : 'belt-strap-middle'))
  // Load and decode every stage up front (kept referenced so the browser holds on to them): otherwise the gap is
  // empty for a moment the first time each stage shows.
  const preloaded = gapUrls.map((url) => Object.assign(new Image(), { src: url }))
  preloaded.forEach((img) => img.decode().catch(() => {}))
  const setGap = (n: number) => root.style.setProperty('--belt-gap', `url(${gapUrls[n]})`)
  setGap(0)
  let last = ''
  let stage = 0

  function update(w: World): void {
    const { hero } = w
    const now = beltStage(hero.hp, maxHp(hero))
    if (now !== stage) {
      // Shake only as it gets worse; regen mending it is quiet.
      if (now > stage) strap.animate([{ transform: 'translateX(-5px)' }, { transform: 'translateX(5px)' }, { transform: 'none' }], { duration: 250 })
      stage = now
      strap.dataset.stage = String(now)
      setGap(now)
    }
    const full = beltFullHere(w)
    const locked = exitLocked(w)
    const total = keysTotal(w)
    const held = keysHeld(w)
    const sig = JSON.stringify([
      hero.armour?.armour ?? null,
      hero.weapon && [hero.weapon.spec.base, hero.weapon.rarity],
      hero.belt.map((i) => i && [i.name, i.spec.base, i.rarity]),
      total,
      held,
      full,
      locked,
    ])
    if (sig === last) return
    last = sig

    const badge = el('div', 'belt-armour')
    badge.textContent = hero.armour ? `${hero.armour.armour}%` : '0%'
    badge.classList.toggle('empty', !hero.armour)

    const sheath = el('div', 'belt-sheath')
    const wielded = hero.weapon && icon(hero.weapon.spec.base)
    if (hero.weapon) sheath.style.setProperty('--glow', css(RARITY_COLOR[hero.weapon.rarity].lit))
    if (wielded) sheath.append(wielded)
    else sheath.classList.add('empty')

    const pouches = hero.belt.map((item) => {
      const p = el('div', full ? 'belt-pouch full' : 'belt-pouch')
      if (item) {
        p.style.setProperty('--glow', css(RARITY_COLOR[item.rarity].lit))
        p.append(pouchContent(item))
      }
      return p
    })

    const ring = el('div', 'belt-keyring')
    for (let i = 0; i < Math.min(total, 3); i++) {
      const x = `${20 + 30 * i}%`
      if (i < held) {
        const key = icon(`key${(i % 3) + 1}`)
        if (key) { key.style.left = x; ring.append(key) }
      } else {
        const glow = el('div', locked ? 'glow flash' : 'glow')
        glow.style.left = x
        ring.append(glow)
      }
    }

    root.style.setProperty('--slots', String(pouches.length))
    strap.replaceChildren(bg, badge, sheath, gap, ...pouches, ring)
  }

  return { update, height: () => h }
}
