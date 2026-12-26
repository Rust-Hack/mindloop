import { expect, it } from 'vitest'
import { isGhostTap } from './tap'

const node = (isConnected: boolean, textContent: string) => ({ isConnected, textContent }) as Element
it('второе касание: лишнее, только если рано, рядом и кнопка уже другая', () => {
  const was = (n: Element) => ({ t: 1000, x: 100, y: 500, node: n, text: 'Понятно' })
  const near = { t: 1120, x: 104, y: 498 }
  expect(isGhostTap(was(node(false, 'Понятно')), near)).toBe(true) // экран сменился
  expect(isGhostTap(was(node(true, 'Не помню')), near)).toBe(true) // та же кнопка, другая надпись
  expect(isGhostTap(was(node(true, 'Понятно')), near)).toBe(false) // ничего не менялось
  expect(isGhostTap(was(node(false, 'Понятно')), { ...near, t: 1400 })).toBe(false) // уже успел увидеть
  expect(isGhostTap(was(node(false, 'Понятно')), { ...near, y: 300 })).toBe(false) // другое место
  expect(isGhostTap(null, near)).toBe(false)
})
