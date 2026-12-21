// «Где мигнуло» (Phaser). Смотришь на точку в центре; у края на миг вспыхивает кружок
// (рядом могут вспыхнуть серые квадратики-«отвлекалки»). Потом нужно нажать на место вспышки.
// Этот файл тянет Phaser, поэтому подключается только через import() — см. screens/BlinkTask.tsx.
import * as Phaser from 'phaser'
import type { BlinkSet } from '../lib/daily'

export interface BlinkHooks {
  onAnswer(correct: boolean): void
  onDone(): void
  /** С какой попытки продолжать (после выхода и возврата). */
  startRound?: number
  /** Тестовый режим: выставляет координаты места вспышки для сквозной проверки. */
  testTarget?(p: { x: number; y: number } | null): void
  /** Во сколько раз быстрее паузы между попытками (1 — обычно; в тестовом режиме меньше). */
  pace?: number
  /** Подбор уровня: принимаем только касание не дальше стольких точек от кружка; мимо — `onMissTap`, ответ ещё ждём. */
  tapRadius?: number
  onMissTap?(): void
}

type Phase = 'intro' | 'ready' | 'flash' | 'answer' | 'feedback'

class BlinkScene extends Phaser.Scene {
  private gfx!: Phaser.GameObjects.Graphics
  private label!: Phaser.GameObjects.Text
  private count!: Phaser.GameObjects.Text
  private phase: Phase = 'intro'
  private round = 0
  private picked = -1

  /** Пауза (окно «Выйти?», свернули игру) и нужно ли после неё показать попытку заново. */
  private held = false
  private replay = false
  /** Нажали мимо кружков (только с `tapRadius`): подсказываем, куда нажимать. */
  private missed = false

  private set: BlinkSet
  private hooks: BlinkHooks

  constructor(set: BlinkSet, hooks: BlinkHooks) {
    super('blink')
    this.set = set
    this.hooks = hooks
  }

  create(): void {
    this.gfx = this.add.graphics()
    const font = { fontFamily: 'system-ui, -apple-system, sans-serif', color: '#c9d4ee' }
    this.label = this.add.text(0, 0, '', { ...font, fontSize: '18px', align: 'center', wordWrap: { width: 200 } }).setOrigin(0.5)
    this.count = this.add.text(12, 10, '', { ...font, fontSize: '16px' })
    this.round = this.hooks.startRound ?? 0
    this.scale.on('resize', () => this.render())
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => this.tap(p.x, p.y))
    if (this.held) { this.replay = true; this.render() } else this.startRound()
  }

  /** Пауза. Если место вспышки ещё не спросили, после паузы попытка показывается заново: недосмотренная вспышка — не ошибка. */
  setHeld(on: boolean): void {
    if (on === this.held) return
    this.held = on
    if (!this.gfx) return // сцена ещё не создана: create() посмотрит на held
    if (on) {
      if (this.phase === 'intro' || this.phase === 'ready' || this.phase === 'flash') {
        this.time.removeAllEvents()
        this.replay = true
        this.phase = 'intro'
        this.render()
      } else this.time.paused = true
    } else {
      this.time.paused = false
      if (this.replay) { this.replay = false; this.startRound() }
    }
  }

  private pos(k: number): { x: number; y: number } {
    const { width: w, height: h } = this.scale
    const a = -Math.PI / 2 + (2 * Math.PI * k) / this.set.dirs
    return { x: w / 2 + Math.cos(a) * (w / 2 - 34), y: h / 2 + Math.sin(a) * (h / 2 - 44) }
  }

  private startRound(): void {
    this.phase = 'intro'
    this.picked = -1
    this.missed = false
    this.render()
    const pace = this.hooks.pace ?? 1
    this.time.delayedCall(700 * pace, () => {
      this.phase = 'ready' // точка в центре загорается: «сейчас мигнёт»
      this.render()
      this.time.delayedCall(450 * pace, () => {
        this.phase = 'flash'
        this.render()
        this.time.delayedCall(this.set.flashMs, () => {
          this.phase = 'answer'
          this.render()
        })
      })
    })
  }

  private tap(x: number, y: number): void {
    if (this.phase !== 'answer' || this.held) return
    let best = 0
    let bd = Infinity
    for (let k = 0; k < this.set.dirs; k++) {
      const p = this.pos(k)
      const d = (p.x - x) ** 2 + (p.y - y) ** 2
      if (d < bd) { bd = d; best = k }
    }
    const r = this.set.rounds[this.round]
    if (!r) return
    if (this.hooks.tapRadius && bd > this.hooks.tapRadius ** 2) { this.missed = true; this.hooks.onMissTap?.(); this.render(); return }
    const ok = best === r.dir
    this.picked = best
    this.phase = 'feedback'
    this.hooks.onAnswer(ok)
    this.render()
    this.time.delayedCall(650 * (this.hooks.pace ?? 1), () => {
      this.round++
      if (this.round >= this.set.rounds.length) this.hooks.onDone()
      else this.startRound()
    })
  }

  private render(): void {
    const r = this.set.rounds[this.round]
    if (!r) return
    const { width: w, height: h } = this.scale
    const g = this.gfx
    g.clear()
    this.count.setText(`${Math.min(this.round + 1, this.set.rounds.length)} из ${this.set.rounds.length}`)
    if (this.phase === 'ready') g.lineStyle(3, 0x7cc4ff, 1).strokeCircle(w / 2, h / 2, 14)
    g.fillStyle(this.phase === 'ready' ? 0x7cc4ff : 0xffffff, 0.9).fillCircle(w / 2, h / 2, 6)
    const msg = this.phase === 'intro' ? 'Смотри на точку в центре' : this.phase === 'answer' ? (this.missed ? 'Нажми на кружок у края' : 'Где мигнуло? Нажми на место') : ''
    this.label.setText(msg).setPosition(w / 2, h / 2 - 64).setWordWrapWidth(Math.max(120, w - 140))
    if (this.phase === 'flash') {
      for (const d of r.distractors) {
        const p = this.pos(d)
        g.fillStyle(0x8892aa, 1).fillRect(p.x - 8, p.y - 8, 16, 16)
      }
      const p = this.pos(r.dir)
      g.fillStyle(0x7cc4ff, 1).fillCircle(p.x, p.y, 18)
    }
    if (this.phase === 'answer' || this.phase === 'feedback') {
      for (let k = 0; k < this.set.dirs; k++) {
        const p = this.pos(k)
        const isTarget = k === r.dir
        const isPicked = k === this.picked
        if (this.phase === 'feedback' && (isTarget || isPicked)) g.fillStyle(isTarget ? 0x35c46b : 0xe5484d, 1).fillCircle(p.x, p.y, 20)
        else g.lineStyle(3, 0xc9d4ee, 0.75).strokeCircle(p.x, p.y, 20)
      }
    }
    if (this.hooks.testTarget) {
      if (this.phase === 'answer') {
        const rect = this.game.canvas.getBoundingClientRect()
        const p = this.pos(r.dir)
        this.hooks.testTarget({ x: rect.left + p.x, y: rect.top + p.y })
      } else this.hooks.testTarget(null)
    }
  }
}

export interface RunningGame { destroy(): void; hold(on: boolean): void }

export function startBlink(parent: HTMLElement, set: BlinkSet, hooks: BlinkHooks): RunningGame {
  const scene = new BlinkScene(set, hooks)
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent,
    backgroundColor: '#1f2a44',
    scale: { mode: Phaser.Scale.RESIZE, width: parent.clientWidth || 360, height: parent.clientHeight || 420 },
    audio: { noAudio: true }, // звуки играет само приложение (src/sound.ts)
    scene,
  })
  return { destroy: () => game.destroy(true), hold: (on) => scene.setHeld(on) }
}
