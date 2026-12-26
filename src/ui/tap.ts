// Второе касание того же места сразу после первого: экран уже сменился, и палец попал бы в кнопку, которой человек ещё не видел
// («Понятно» → «Сегодня без капсулы», «Показать» → «Не помню»). Такое касание не принимаем нигде в игре.
const GAP_MS = 350
const NEAR_PX = 40

interface Tap { t: number; x: number; y: number; node: Element; text: string }
/** Лишнее ли касание `now` после `was`: рано, рядом, а прежней кнопки уже нет или на ней другая надпись. */
export function isGhostTap(was: Tap | null, now: Pick<Tap, 't' | 'x' | 'y'>): boolean {
  return !!was && now.t - was.t < GAP_MS && Math.hypot(now.x - was.x, now.y - was.y) < NEAR_PX && (!was.node.isConnected || (was.node.textContent ?? '') !== was.text)
}

export function guardTaps(): void {
  let was: Tap | null = null
  document.addEventListener('click', (e) => {
    if (e.detail === 0 || !(e.target instanceof Element)) return // с клавиатуры и от чтения с экрана — всегда принимаем
    const at = { t: e.timeStamp, x: e.clientX, y: e.clientY }
    if (isGhostTap(was, at)) { e.stopImmediatePropagation(); e.preventDefault(); return }
    const node = e.target.closest('button, a, label') ?? e.target
    was = { ...at, node, text: node.textContent ?? '' }
  }, true)
}
