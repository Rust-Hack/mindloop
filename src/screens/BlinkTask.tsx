import { useEffect, useMemo, useRef, useState } from 'react'
import { BLINK_MASK_MS, genBlink, withSwap, type BlinkSign, type Swap } from '../lib/daily'
import { levelForDate } from '../lib/difficulty'
import { speed, TEST } from '../state'
import { feedback } from '../ui/feedback'
import { useCountdown, usePaused } from '../ui/pause'
import { TaskTop } from '../ui/TaskTop'

/** Показ (от «смотри» до штриховки) → знак → место → разбор. */
type Phase = 'intro' | 'ready' | 'flash' | 'mask' | 'sign' | 'place' | 'result'
const SHOW: Phase[] = ['intro', 'ready', 'flash', 'mask']
const DOUBLE_TAP_MS = 300
const SIGNS: BlinkSign[] = ['plus', 'cross']
const SIGN_NAME: Record<BlinkSign, string> = { plus: 'Плюс', cross: 'Крест' }
/** Куда смотрит прорезь: 0 — вверх (это цель), дальше по часовой. */
const GAP_UP = 0

/** Кольцо с прорезью. Все кольца одного размера и цвета: отличается только прорезь. */
export function Ring({ gap, size = 40 }: { gap: number; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true">
      <circle cx="20" cy="20" r="14" fill="none" stroke="currentColor" strokeWidth="6" pathLength="100" strokeDasharray="82 18" transform={`rotate(${gap * 90 - 90 + 32.4} 20 20)`} />
    </svg>
  )
}
export function Sign({ id, size = 40 }: { id: BlinkSign; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true">
      <path d="M20 6V34M6 20H34" stroke="currentColor" strokeWidth="6" strokeLinecap="round" transform={id === 'cross' ? 'rotate(45 20 20)' : undefined} />
    </svg>
  )
}

/** «Где мигнуло»: за один взгляд поймать знак в центре и кольцо с прорезью сверху у края. Верно — только если совпало и то и другое.
 *  Пауза посреди показа — попытка показывается заново: недосмотренная вспышка не ошибка. */
export function BlinkTask({ date, level, rounds, slowMs, startAt, onAnswer, onDone, swap }: { swap?: Swap | undefined; date: string; level?: number; rounds?: number; /** Проба: своя длина вспышки. */ slowMs?: number; startAt: number; onAnswer: (ok: boolean) => void; onDone: () => void }) {
  const set = useMemo(() => {
    const s = genBlink(date, level, rounds)
    return { ...s, rounds: withSwap(s.rounds, swap, (x) => genBlink(x, level ?? levelForDate(date), rounds).rounds, date) }
  }, [date, level, rounds, swap])
  const [round, setRound] = useState(startAt)
  const [phase, setPhase] = useState<Phase>('intro')
  const [sign, setSign] = useState<BlinkSign | null>(null)
  const [place, setPlace] = useState(-1)
  const paused = usePaused()
  const pace = Math.max(speed, 0.2)
  const signAt = useRef(0)
  const r = set.rounds[round]
  const ok = !!r && sign === r.sign && place === r.dir

  useEffect(() => { if (paused) setPhase((p) => (SHOW.includes(p) ? 'intro' : p)) }, [paused])
  useCountdown(phase === 'intro', 600 * pace, round, () => setPhase('ready'))
  useCountdown(phase === 'ready', 450 * pace, round, () => setPhase('flash'))
  useCountdown(phase === 'flash', slowMs ?? set.flashMs, round, () => setPhase('mask'))
  useCountdown(phase === 'mask', BLINK_MASK_MS, round, () => setPhase('sign'))
  useCountdown(phase === 'result', (ok ? 700 : 1600) * pace, round, () => {
    if (round + 1 >= set.rounds.length) onDone()
    else { setRound(round + 1); setSign(null); setPlace(-1); setPhase('intro') }
  })
  if (!r) return null

  const pickSign = (id: BlinkSign) => { if (phase === 'sign') { signAt.current = Date.now(); setSign(id); setPhase('place') } }
  const pickPlace = (k: number) => {
    // Двойное нажатие на «Плюс» или «Крест» не должно попасть в кольцо, которое оказалось под пальцем.
    if (phase !== 'place' || Date.now() - signAt.current < (TEST ? 0 : DOUBLE_TAP_MS)) return
    const right = sign === r.sign && k === r.dir
    feedback(right)
    onAnswer(right)
    setPlace(k)
    setPhase('result')
  }
  const at = (k: number) => {
    const a = -Math.PI / 2 + (2 * Math.PI * k) / set.dirs
    return { left: `${50 + Math.cos(a) * 41}%`, top: `${50 + Math.sin(a) * 41}%` }
  }
  const gapAt = (k: number): number | undefined => (k === r.dir ? GAP_UP : r.others.find((o) => o.dir === k)?.gap)
  const line = phase === 'sign' ? 'Что было в центре?'
    : phase === 'place' ? 'Где было такое кольцо?'
    : phase !== 'result' ? 'Смотри в центр'
    : ok ? 'Поймал оба!'
    : `Знак — ${sign === r.sign ? 'верно' : 'нет'}, место — ${place === r.dir ? 'верно' : 'нет'}`

  return (
    <div className="task blink" data-testid="blink" data-phase={phase} data-answer={TEST && (phase === 'sign' || phase === 'place') ? `${r.sign}:${r.dir}` : undefined}>
      <TaskTop n={round + 1} of={set.rounds.length} />
      <p className={phase === 'sign' ? 'prompt off' : 'prompt'} role="status">{line}</p>
      <div className="blink-field">
        <div className="blink-center">
          {phase === 'intro' && <span className="blink-dot" />}
          {phase === 'ready' && <span className="blink-dot on" />}
          {(phase === 'flash' || phase === 'result') && <Sign id={r.sign} />}
          {phase === 'mask' && <span className="blink-mask" />}
        </div>
        {Array.from({ length: set.dirs }, (_, k) => {
          const gap = gapAt(k)
          const res = phase === 'result' ? (k === r.dir ? 'good' : k === place ? 'bad' : '') : ''
          return (
            <button key={k} className={`blink-spot ${phase === 'place' ? 'ask' : ''} ${res}`} style={at(k)} data-spot={k} disabled={phase !== 'place'} aria-label={`Место ${k + 1} из ${set.dirs}`} onClick={() => pickPlace(k)}>
              {(phase === 'flash' || res === 'good') && gap !== undefined && <Ring gap={gap} />}
              {phase === 'mask' && <span className="blink-mask" />}
            </button>
          )
        })}
        {/* Вопрос про знак — там же, где он мигнул, вместе с ответами: глаз никуда не бежит. */}
        {phase === 'sign' && (
          <div className="blink-ask">
            <p aria-hidden="true">{line}</p>
            <div className="opts2 blink-signs">
              {SIGNS.map((id) => <button key={id} className="opt" data-sign={id} onClick={() => pickSign(id)}><Sign id={id} size={32} />{SIGN_NAME[id]}</button>)}
            </div>
          </div>
        )}
      </div>
      {/* Низ всегда одной высоты: пока смотрим — что ловить, потом образец кольца. */}
      <div className="blink-foot">
        {phase === 'sign' ? null : phase === 'place' ? <p className="blink-key"><span className="hit"><Ring gap={GAP_UP} size={32} /></span>Нажми на его место</p>
          : phase !== 'result' ? <p className="blink-key"><span>Поймай знак в центре и кольцо</span><span className="hit"><Ring gap={GAP_UP} size={32} /></span></p> : null}
      </div>
    </div>
  )
}
