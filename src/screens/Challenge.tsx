import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { warmStart } from '../lib/daily'
import { addDays, dayMonth } from '../lib/dates'
import { levelForDate } from '../lib/difficulty'
import { STEP_TOTAL, comeBack, completeStep, currentStep, recordAnswer, skipForOld, startProgress, stepsFor, toDayRecord, type Progress, type StepId } from '../lib/progress'
import type { DayRecord } from '../lib/score'
import { addMiss, beginCall, commitDay, dropOld, getOld, getProgress, getSave, patch, setOld, setProgress, yesterdayRecord } from '../state'
import { Bar } from '../ui/Bar'
import { DayResult } from '../ui/DayResult'
import { Play } from '../ui/Play'
import { BlinkTask } from './BlinkTask'
import { CapsuleMake } from './CapsuleMake'
import { CountTask } from './CountTask'
import { FindTask } from './FindTask'
import { HowTo } from './HowTo'
import { PairsQuiz, PairsShow } from './Pairs'

const HOWTO_KEY: Record<StepId, string | null> = { yq: 'yesterday', find: 'find', pairs: 'yesterday', capsule: 'capsule', blink: 'blink', count: 'count', recall: null }
const LABEL: Record<StepId, string> = {
  yq: 'Вчерашнее: выбор из вариантов',
  find: 'Найди на месте',
  pairs: 'Вчерашнее: запомни на завтра',
  capsule: 'Капсула на завтра',
  blink: 'Где мигнуло',
  count: 'Счёт на лету',
  recall: 'Вчерашнее: закрепляем',
}

/** Берём начатый вызов этой даты или начинаем новый. Ход пишется в сохранение после каждого ответа.
 *  Недоигранный вызов прошлого дня при этом не теряется: он переезжает в `old`. */
function initial(date: string, counted: boolean): Progress {
  if (!counted) {
    const o = getOld()
    const p = o ? skipForOld(o) : startProgress(date, false)
    setOld(p)
    return p
  }
  const p = getProgress()
  if (p && p.date === date) {
    const back = comeBack(p)
    if (back !== p) setProgress(back)
    return back
  }
  const before = getOld(date)
  if (before) setOld(before)
  return beginCall(date, yesterdayRecord(date)?.memorized === true)
}

/** Вызов дня. `date` — дата вызова: если наступила полночь, начатый вызов доигрывается под своей датой.
 *  `counted={false}` — старая попытка вне зачёта: ни серии, ни итога дня, ни отправки друзьям. */
export function Challenge({ date, counted = true, onExit, onFinish }: { date: string; counted?: boolean; onExit: () => void; /** `saved` — итог дня записан; null — вне зачёта или этот день уже был. */ onFinish: (day: DayRecord | null, saved: boolean) => void }) {
  const [p, setP] = useState<Progress>(() => initial(date, counted))
  const [result, setResult] = useState<DayRecord | null>(null)
  const ref = useRef(p)
  const [intro, setIntro] = useState(() => p.done === 0)
  const steps = stepsFor(p.hadYesterday, p.v)
  const step = currentStep(p)

  /** Вызов уже завершён: запоздалые нажатия ничего не меняют. */
  const over = useRef(false)

  const update = useCallback((np: Progress, answered = false, noCapsule = false) => {
    ref.current = np
    setP(np)
    if (counted) setProgress(np, answered, noCapsule)
    else setOld(np)
  }, [counted])


  /** Закрыть шаг `n`. Событие прошлого экрана, второе нажатие и шаг без нужного числа ответов не принимаем: `ref` уже новый, хотя экран ещё старый. */
  const complete = useCallback((n: number, noCapsule = false) => {
    if (over.current || ref.current.n !== n) return
    const shown = currentStep(ref.current)
    if (shown && ref.current.done < STEP_TOTAL[shown]) return
    const { progress: next, finished: last } = completeStep(ref.current)
    const progress = counted ? next : skipForOld(next)
    const finished = last || !currentStep(progress)
    if (finished) over.current = true
    if (finished && !counted) {
      dropOld(date)
      setResult(toDayRecord(progress))
    } else if (finished) {
      const day = toDayRecord(progress)
      const how = commitDay(day)
      if (how === 'repeat') setProgress(null)
      onFinish(how === 'repeat' ? null : day, how === 'ok')
    } else {
      update(progress, false, noCapsule)
      setIntro(true)
    }
  }, [update, onFinish, counted, date])

  // Вышли в момент, когда последний ответ шага уже дан, — шаг закрываем сразу при возврате.
  useEffect(() => {
    const s = currentStep(ref.current)
    if (!s || (STEP_TOTAL[s] > 0 && ref.current.done >= STEP_TOTAL[s])) complete(ref.current.n)
  }, [complete])

  // Экран шага отвечает только за свой шаг.
  const n = p.n
  const onAnswer = useCallback((ok: boolean) => { if (ref.current.n === n) update(recordAnswer(ref.current, ok), true) }, [update, n])
  const onDone = useCallback(() => complete(n), [complete, n])
  const onSkip = useCallback(() => complete(n, true), [complete, n])

  const redo = p.redo?.n === p.n ? p.redo : undefined
  const at = redo?.at, times = redo?.k
  const swap = useMemo(() => (at === undefined || times === undefined ? undefined : { at, k: times }), [at, times])

  if (result) {
    return (
      <main className="screen" data-testid="old-result">
        <p className="eyebrow">Вне зачёта</p>
        <h2>Вызов за {dayMonth(date)} доигран</h2>
        <DayResult day={result} />
        <p className="hint">Серия, «Мой путь» и результат для друзей от этого не меняются.</p>
        <button className="btn" onClick={onExit}>На главный экран</button>
      </main>
    )
  }

  if (!step) return null
  const key = HOWTO_KEY[step]
  if (intro && key && !getSave().seenHowTo[key]) {
    return <HowTo onBack={onExit} keyName={key} onOk={() => { patch({ seenHowTo: { ...getSave().seenHowTo, [key]: true } }); setIntro(false) }} />
  }

  const start = p.done
  let body
  if (step === 'yq') body = <PairsQuiz date={addDays(date, -1)} indices={[0, 1, 2, 3, 4]} title="Вчерашнее" startAt={start} onAnswer={onAnswer} onDone={onDone} />
  else if (step === 'find') body = <FindTask warm={warmStart(date)} swap={swap} date={date} startAt={start} onAnswer={onAnswer} onDone={onDone} />
  else if (step === 'pairs') body = <PairsShow date={date} onDone={onDone} />
  else if (step === 'capsule') body = <CapsuleMake day={date} onDone={onDone} onSkip={onSkip} />
  else if (step === 'blink') body = <BlinkTask swap={swap} date={date} startAt={start} onAnswer={onAnswer} onDone={onDone} />
  else if (step === 'count') body = <CountTask swap={swap} date={date} startAt={start} onAnswer={onAnswer} onDone={onDone} onMiss={(q, x) => addMiss({ date, from: 'day', level: levelForDate(date), late: x === null, picked: x === null ? null : String(x), count: q })} />
  else body = <PairsQuiz date={date} indices={[0]} title="Проверим пару, которая только что была" startAt={start} onAnswer={onAnswer} onDone={onDone} />

  return (
    <Play>
      <Bar label={counted ? LABEL[step] : `${LABEL[step]} · вне зачёта`} steps={steps.length} current={p.n} onExit={onExit} timed={step !== 'yq' && step !== 'recall' && step !== 'capsule'} />
      {body}
    </Play>
  )
}
