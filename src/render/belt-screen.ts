import type { Command, Item, World } from '../sim/types'
import { spriteUrl } from './assets'
import { RARITY_COLOR } from './config'
import { maxHp } from '../sim/world'
import { armourText, itemText, weaponText } from './hud'

const css = (color: number) => `#${color.toString(16).padStart(6, '0')}`

/** One line of item text in its rarity colour, after the item's icon if it has one; dimmed when there is nothing there. */
function line(tag: 'p' | 'span', text: string, item: Item | null): HTMLElement {
  const el = document.createElement(tag)
  const url = item && spriteUrl(item.spec.base)
  if (url) {
    const icon = document.createElement('img')
    icon.src = url
    icon.alt = ''
    icon.className = 'icon'
    el.append(icon)
  }
  el.append(text)
  if (item) el.style.color = css(RARITY_COLOR[item.rarity].lit)
  else el.className = 'empty'
  return el
}

/**
 * Fills the belt dialog: what the hero wears, then every belt slot with Equip and Drop buttons. It only reads the
 * world; the buttons hand a command to `send`, which applies it and calls this again.
 */
export function renderBelt(dialog: HTMLElement, w: World, send: (c: Command) => void): void {
  const { hero } = w
  dialog.querySelector('#worn')!.replaceChildren(line('p', weaponText(w), hero.weapon), line('p', armourText(w), hero.armour))
  dialog.querySelector('#hp')!.textContent = `HP ${Math.ceil(Math.max(0, hero.hp))} / ${maxHp(hero)}`
  dialog.querySelector('#slots')!.replaceChildren(
    ...hero.belt.map((item, slot) => {
      const li = document.createElement('li')
      li.append(line('span', item ? itemText(item) : 'Empty', item))
      if (item) {
        for (const [type, label] of [['equip', 'Equip'], ['drop', 'Drop']] as const) {
          const button = document.createElement('button')
          button.textContent = label
          button.setAttribute('aria-label', `${label} ${item.name}`)
          button.addEventListener('click', () => send({ type, slot }))
          li.append(button)
        }
      }
      return li
    }),
  )
}
