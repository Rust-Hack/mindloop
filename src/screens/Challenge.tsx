import { useCallback, useEffect, useRef, useState } from 'react'
import { addDays } from '../lib/dates'
import { STEP_TOTAL, completeStep, currentStep, recordAnswer, startProgress, stepsFor, toDayRecord, type Progress, type StepId } from '../lib/progress'
import { commitDay, getProgress, getSave, patch, setProgress, yesterdayRecord } from '../state'
import { Bar } from '../ui/Bar'
import { BlinkTask } from './BlinkTask'
import { CountTask } from './CountTask'
import { FindTask } from './FindTask'
import { HowTo } from './HowTo'
import { PairsQuiz, PairsShow } from './Pairs'

const HOWTO_KEY: Record<StepId, string | null> = { yq: 'yesterday', find: 'find', pairs: 'yesterday', blink: 'blink', count: 'count', recall: null }
const LABEL: Record<StepId, string> = {
  yq: 'Вчерашнее: вспомни',
  find: 'Найди на месте',
  pairs: 'Вчерашнее: запомни на завтра',
  blink: 'Где мигнуло',
  count: 'Счёт на лету',
  recall: 'Вчерашнее: закрепляем',
}

/** Берём начатый вызов этой даты или начинаем новый. Ход пишется в сохранение после каждого ответа. */
function initial(date: string): Progress {
  const p = getProgress()
  if (p && p.date === date) return p
  const fresh = startProgress(date, yesterdayRecord(date)?.memorized === true)
  setProgress(fresh)
  return fresh
}

/** Вызов дня. `date` — дата вызова: если наступила полночь, начатый вызов доигрывается под своей датой. */
export function Challenge({ date, onExit, onFinish }: { date: string; onExit: () => void; onFinish: () => void }) {
  const [p, setP] = useState<Progress>(() => initial(date))
  const ref = useRef(p)
  const [intro, setIntro] = useState(() => p.done === 0)
  const steps = stepsFor(p.hadYesterday)
  const step = currentStep(p) as StepId

  const update = useCallback((np: Progress) => {
    ref.current = np
    setP(np)
    setProgress(np)
  }, [])

  const onAnswer = useCallback((ok: boolean) => update(recordAnswer(ref.current, ok)), [update])

  const complete = useCallback(() => {
    const { progress, finished } = completeStep(ref.current)
    if (finished) {
      commitDay(toDayRecord(progress))
      setProgress(null)
      onFinish()
    } else {
      update(progress)
      setIntro(true)
    }
  }, [update, onFinish])

  // Вышли в момент, когда последний ответ шага уже дан, — шаг закрываем сразу при возврате.
  useEffect(() => {
    const s = currentStep(ref.current)
    if (s && STEP_TOTAL[s] > 0 && ref.current.done >= STEP_TOTAL[s]) complete()
  }, [complete])

  const key = HOWTO_KEY[step]
  if (intro && key && !getSave().seenHowTo[key]) {
    return <HowTo keyName={key} onOk={() => { patch({ seenHowTo: { ...getSave().seenHowTo, [key]: true } }); setIntro(false) }} />
  }

  const start = p.done
  let body
  if (step === 'yq') body = <PairsQuiz date={addDays(date, -1)} indices={[0, 1, 2, 3, 4]} title="Вчерашнее" startAt={start} onAnswer={onAnswer} onDone={complete} />
  else if (step === 'find') body = <FindTask date={date} startAt={start} onAnswer={onAnswer} onDone={complete} />
  else if (step === 'pairs') body = <PairsShow date={date} onDone={complete} />
  else if (step === 'blink') body = <BlinkTask date={date} startAt={start} onAnswer={onAnswer} onDone={complete} />
  else if (step === 'count') body = <CountTask date={date} startAt={start} onAnswer={onAnswer} onDone={complete} />
  else body = <PairsQuiz date={date} indices={[0]} title="Проверим пару, которую только что запоминал" startAt={start} onAnswer={onAnswer} onDone={complete} />

  return (
    <main className="screen play">
      <Bar label={LABEL[step]} steps={steps.length} current={p.n} onExit={onExit} />
      {body}
    </main>
  )
}
