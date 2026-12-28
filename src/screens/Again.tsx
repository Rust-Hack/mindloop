import { useCallback, useRef, useState } from 'react'
import { warmStart } from '../lib/daily'
import { levelForDate } from '../lib/difficulty'
import { dayMonth } from '../lib/dates'
import { dayTotal, type DayRecord } from '../lib/score'
import { setPast, today } from '../state'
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
/** `past` — вызов прошлого дня (Плюс): те же задания, что были тогда, тоже без зачёта; запоминаем только счёт. */
export function Again({ onExit, past }: { onExit: () => void; past?: string }) {
  const [seed, setSeed] = useState(() => past ?? newSeed())
  const [n, setN] = useState(0)
  const [date] = useState(() => past ?? today())
  const [level] = useState(() => levelForDate(date))
  const [tasks, setTasks] = useState<DayRecord['tasks']>({})
  const got = useRef<boolean[]>([])

  const onAnswer = useCallback((ok: boolean) => { got.current.push(ok) }, [])
  const step = STEPS[n]
  const onDone = () => {
    if (!step) return
    const r = got.current
    got.current = []
    const all = { ...tasks, [step]: { correct: r.filter(Boolean).length, total: r.length } }
    setTasks(all)
    setN(n + 1)
    const sum = past && n + 1 === STEPS.length ? dayTotal({ date, memorized: false, tasks: all, yesterday: null }) : null
    if (past && sum) setPast(past, sum)
  }

  if (!step) {
    return (
      <main className="screen" data-testid="again-result">
        <p className="eyebrow">Без зачёта</p>
        <h2>{past ? `Вызов за ${dayMonth(past)}` : 'Сыграно ещё раз'}</h2>
        <DayResult day={{ date, memorized: false, yesterday: null, tasks }} />
        <p className="hint">{past ? 'Серия и результат сегодняшнего вызова остались прежними.' : 'Результат дня и серия остались прежними.'}</p>
        <div className="foot">
          {!past && <button className="btn" onClick={() => { setTasks({}); setSeed(newSeed()); setN(0) }}>Ещё раз</button>}
          <button className={past ? 'btn' : 'btn secondary'} onClick={onExit}>{past ? 'К прошлым вызовам' : 'На главный экран'}</button>
        </div>
      </main>
    )
  }
  const p = { date: seed, level, startAt: 0, onAnswer, onDone }
  return (
    <Play>
      <Bar label={`${LABEL[step]} · без зачёта`} steps={STEPS.length} current={n} onExit={onExit} title="Выйти?" note="Эта игра без зачёта: результат дня не изменится." timed />
      {step === 'find' ? <FindTask key={seed} warm={warmStart(date)} {...p} /> : step === 'blink' ? <BlinkTask key={seed} {...p} /> : <CountTask key={seed} {...p} />}
    </Play>
  )
}
