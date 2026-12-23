import { useCallback, useRef, useState } from 'react'
import { levelForDate } from '../lib/difficulty'
import type { DayRecord } from '../lib/score'
import { today } from '../state'
import { Bar } from '../ui/Bar'
import { DayResult } from '../ui/DayResult'
import { Play } from '../ui/Play'
import { BlinkTask } from './BlinkTask'
import { CountTask } from './CountTask'
import { FindTask } from './FindTask'

const STEPS = ['find', 'blink', 'count'] as const
const LABEL = { find: 'Найди на месте', blink: 'Где мигнуло', count: 'Счёт на лету' }
const newSeed = () => `ещё-${Date.now()}-${Math.random()}`

/** «Сыграть ещё» после вызова дня: те же три игры на сегодняшнем уровне, но с новыми заданиями.
 *  Нигде не хранится: день, серия, уровни, разбор ошибок и друзья от этого не меняются. */
export function Again({ onExit }: { onExit: () => void }) {
  const [seed, setSeed] = useState(newSeed)
  const [n, setN] = useState(0)
  const [date] = useState(today)
  const [level] = useState(() => levelForDate(date))
  const [tasks, setTasks] = useState<DayRecord['tasks']>({})
  const got = useRef<boolean[]>([])

  const onAnswer = useCallback((ok: boolean) => { got.current.push(ok) }, [])
  const step = STEPS[n]
  const onDone = () => {
    if (!step) return
    const r = got.current
    got.current = []
    setTasks({ ...tasks, [step]: { correct: r.filter(Boolean).length, total: r.length } })
    setN(n + 1)
  }

  if (!step) {
    return (
      <main className="screen" data-testid="again-result">
        <p className="eyebrow">Без зачёта</p>
        <h2>Сыграно ещё раз</h2>
        <DayResult day={{ date, memorized: false, yesterday: null, tasks }} />
        <p className="hint">Результат дня и серия остались прежними.</p>
        <div className="foot">
          <button className="btn" onClick={() => { setTasks({}); setSeed(newSeed()); setN(0) }}>Ещё раз</button>
          <button className="btn secondary" onClick={onExit}>На главный экран</button>
        </div>
      </main>
    )
  }
  const p = { date: seed, level, startAt: 0, onAnswer, onDone }
  return (
    <Play>
      <Bar label={`${LABEL[step]} · без зачёта`} steps={STEPS.length} current={n} onExit={onExit} title="Выйти?" note="Эта игра без зачёта: результат дня не изменится." timed />
      {step === 'find' ? <FindTask key={seed} {...p} /> : step === 'blink' ? <BlinkTask key={seed} {...p} /> : <CountTask key={seed} {...p} />}
    </Play>
  )
}
