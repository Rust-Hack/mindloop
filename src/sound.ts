// Звуки синтезируются в браузере и включаются после первого касания (требование браузеров).
// Выключается кнопкой; без Web Audio игра просто молчит.
let ctx: AudioContext | null = null
let enabled = true

export const setSoundEnabled = (on: boolean) => { enabled = on }

function ensure(): AudioContext | null {
  if (ctx) return ctx
  try {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (AC) ctx = new AC()
  } catch {
    ctx = null
  }
  return ctx
}

/** Вызвать один раз при старте. Звук разрешают только в ответ на касание, а после сворачивания телефон его снова усыпляет:
 *  поэтому будим на каждом касании, если он не идёт. */
export function unlockOnFirstTouch(): void {
  const go = () => { if (ctx?.state !== 'running') void ensure()?.resume().catch(() => {}) }
  for (const ev of ['pointerup', 'touchend', 'keydown']) window.addEventListener(ev, go, { passive: true })
}

function tone(freq: number, start: number, dur: number, type: OscillatorType = 'sine', gain = 0.08): void {
  if (!ctx) return
  const o = ctx.createOscillator()
  const g = ctx.createGain()
  const t = ctx.currentTime + start
  o.type = type
  o.frequency.value = freq
  g.gain.setValueAtTime(gain, t)
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  o.connect(g).connect(ctx.destination)
  o.start(t)
  o.stop(t + dur + 0.02)
}

export type Sfx = 'ok' | 'bad' | 'done'

export function sfx(kind: Sfx): void {
  if (!enabled || !ctx || ctx.state !== 'running') return
  try {
    if (kind === 'ok') { tone(660, 0, 0.12); tone(880, 0.09, 0.16) }
    else if (kind === 'bad') tone(180, 0, 0.22, 'triangle', 0.1)
    else { tone(523, 0, 0.14); tone(659, 0.12, 0.14); tone(784, 0.24, 0.26) }
  } catch {
    // звук — украшение
  }
}
