import type { Item, World } from '../sim/types'
import { keysHeld, keysTotal } from '../sim/world'
import { spriteUrl } from './assets'
import { RARITY_COLOR } from './config'
import { beltMessage, exitLocked } from './hud'

const css = (color: number) => `#${color.toString(16).padStart(6, '0')}`

const HOOK_SVG =
  '<svg viewBox="0 0 20 44" aria-hidden="true"><path d="M10 0v28a6 6 0 1 1-6-6" fill="none" stroke="#c9a54b" stroke-width="3" stroke-linecap="round"/></svg>'
const RING_SVG =
  '<svg viewBox="0 0 100 24" preserveAspectRatio="none" aria-hidden="true"><rect x="2" y="4" width="96" height="14" rx="7" fill="none" stroke="#9aa0a8" stroke-width="4"/></svg>'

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
  return icon(item.spec.base) ?? document.createTextNode(item.name)
}

/**
 * The belt along the bottom of the screen: an HTML/CSS overlay that replaces the text HUD. `update` is called every
 * frame but only touches the DOM when what is shown has changed (compared by a signature string).
 * `height()` is the belt's height in CSS px, kept by a ResizeObserver, for the camera offset.
 */
export function createBeltHud(root: HTMLElement, onOpen: () => void) {
  const message = el('div', 'belt-message')
  const strap = el('div', 'belt-strap')
  strap.setAttribute('role', 'button')
  strap.setAttribute('aria-label', 'Open the belt (I)')
  strap.addEventListener('click', onOpen)
  root.replaceChildren(message, strap)
  let h = 0
  new ResizeObserver(() => (h = strap.offsetHeight)).observe(strap)
  let last = ''

  function update(w: World): void {
    const { hero } = w
    const msg = beltMessage(w)
    const locked = exitLocked(w)
    const total = keysTotal(w)
    const held = keysHeld(w)
    const sig = JSON.stringify([
      hero.armour?.armour ?? null,
      hero.weapon && [hero.weapon.spec.base, hero.weapon.rarity],
      hero.belt.map((i) => i && [i.name, i.spec.base, i.rarity]),
      total,
      held,
      msg,
      locked,
    ])
    if (sig === last) return
    last = sig

    message.textContent = msg ?? ''
    message.classList.toggle('on', msg !== null)

    const badge = el('div', 'belt-armour')
    badge.textContent = hero.armour ? `${hero.armour.armour}%` : '0%'
    badge.classList.toggle('empty', !hero.armour)

    const sheath = el('div', 'belt-sheath')
    const wielded = hero.weapon && icon(hero.weapon.spec.base)
    if (hero.weapon) sheath.style.borderColor = css(RARITY_COLOR[hero.weapon.rarity].lit)
    if (wielded) sheath.append(wielded)
    else sheath.classList.add('empty')

    const pouches = hero.belt.map((item) => {
      const p = el('div', 'belt-pouch')
      if (item) {
        p.style.borderColor = css(RARITY_COLOR[item.rarity].lit)
        p.append(pouchContent(item))
      }
      return p
    })

    const ring = el('div', 'belt-keyring')
    ring.append(el('div', 'ring', RING_SVG))
    const hooks = el('div', 'hooks')
    for (let i = 0; i < total; i++) {
      const hook = el('div', i < held ? 'hook' : locked ? 'hook flash' : 'hook', HOOK_SVG)
      const key = i < held ? icon(`key${(i % 3) + 1}`) : null
      if (key) hook.append(key)
      hooks.append(hook)
    }
    ring.append(hooks)

    strap.replaceChildren(badge, sheath, ...pouches, ring)
  }

  return { update, height: () => h }
}
