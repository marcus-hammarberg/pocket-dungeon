import type { Item, World } from '../sim/types'
import { keysHeld, keysTotal, maxHp } from '../sim/world'
import { spriteUrl } from './assets'
import { RARITY_COLOR } from './config'
import { beltMessage, beltStage, exitLocked } from './hud'

/** The damage drawn over the strap, cumulative: scratches, cracks and popped stitches, a tear, a near split. Shown by CSS from `data-stage`. */
const DAMAGE_SVG = `<svg class="belt-damage" viewBox="0 0 720 100" preserveAspectRatio="none" aria-hidden="true">
<g class="d1" stroke="#e6c88c" stroke-width="1.5" opacity="0.6" fill="none"><path d="M90 30l40 6M96 40l30 4M400 62l50-6M410 70l36-4M600 28l34 8"/></g>
<g class="d2" fill="none"><path d="M250 12l14 22-10 14 16 20M520 88l-12-26 14-16-8-24" stroke="#150b05" stroke-width="2.5"/><path d="M330 8v10M345 8v10M560 8v10" stroke="#150b05" stroke-width="4" stroke-linecap="round"/></g>
<g class="d3"><path d="M150 0l24 30-18 12 22 20-14 38H120l10-38-16-20 20-14-18-28z" fill="#0d0603"/><path d="M150 0l24 30-18 12 22 20-14 38" fill="none" stroke="#c9a070" stroke-width="2" stroke-dasharray="3 3"/></g>
<g class="d4"><path d="M350 0l-16 24 22 14-20 20 18 18-14 24h34l-4-24 18-18-18-20 16-14-8-24z" fill="#050201"/><path d="M345 28l22 8M340 55l26-6M346 78l20-10" stroke="#c9a070" stroke-width="2"/></g>
</svg>`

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
  strap.dataset.stage = '0'
  let h = 0
  new ResizeObserver(() => (h = strap.offsetHeight)).observe(strap)
  const damage = el('div', '', DAMAGE_SVG).firstElementChild!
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
    }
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

    strap.replaceChildren(damage, badge, sheath, ...pouches, ring)
  }

  return { update, height: () => h }
}
