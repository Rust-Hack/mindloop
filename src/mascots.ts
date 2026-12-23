import hero from './assets/mascot/hero.webp'
import wink from './assets/mascot/wink.webp'
import oops from './assets/mascot/oops.webp'
import hello from './assets/mascot/hello.webp'
import capsule from './assets/mascot/capsule.webp'
import cards from './assets/mascot/cards.webp'
import friends from './assets/mascot/friends.webp'
import win from './assets/mascot/win.webp'
import train from './assets/mascot/train.webp'

// Герой Mindloop: бирюзовый персонаж. Картинки нарисованы ChatGPT по заданию, исходники — assets-src/mascot/.
export const SRC = { hero, wink, oops, hello, capsule, cards, friends, win, train }

/** Картинки остальных экранов докачиваем заранее, когда игра уже открылась: связь пропадёт посреди вызова — герой не превратится в пустую рамку. */
export function warmMascots(): void {
  const go = () => setTimeout(() => { for (const src of Object.values(SRC)) new Image().src = src }, 2500)
  if (document.readyState === 'complete') go()
  else globalThis.addEventListener('load', go, { once: true })
}
