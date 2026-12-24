import { useCallback, useEffect, useRef, useState } from 'react'
import { ladderNote } from '../lib/ladder'
import { Mascot } from '../Mascot'
import { poseFor } from '../lib/score'
import { atTop, fitBase } from '../lib/fit'
import type { FitNext } from '../lib/fitPlan'
import { both, fitCheck, fitDropped, run, type Event } from '../lib/pilot'
import { addDays } from '../lib/dates'
import { TITLE, BLOCK_MINUTES, HOWTO_OF, LEVEL_OF, POOL, setRounds } from '../lib/tasks'
import { factLine, resultLine, stepText } from '../lib/trainResult'
import { accept, activeTrain, arm, cancelTrial, completeSet, countGen, endEarly, isEmptyStart, isFinished, keepTrial, levelOf, newSession, pickPlan, pickShort, playLevel, recordAnswer, renewTrial, seedOf, swapTask, taskOf, trialBegun, trialChanged, weakTask } from '../lib/training'
import type { BlockLog, PalaceSave, TrainingData, TrainSession } from '../lib/trainTypes'
import { missToReview, type Miss } from '../lib/misses'
import { acceptTraining, addMiss, getSave, getTraining, patch, PLAN_OVERRIDE, SHORT, setTraining, today, trainAnswer } from '../state'
import { Bar } from '../ui/Bar'
import { Play } from '../ui/Play'
import { BlinkTask } from './BlinkTask'
import { CountTask } from './CountTask'
import { FindTask } from './FindTask'
import { Fit } from './Fit'
import { HOWTO, HowTo } from './HowTo'
import { NextTask } from './train/NextTask'
import { OrderTask } from './train/OrderTask'
import { PalaceTask } from './train/PalaceTask'
import { ShiftTask } from './train/ShiftTask'
import { TrainDetails } from './TrainCard'
import { Scene } from '../ui/Scene'
import { Head } from '../ui/Head'
import { Modal } from '../ui/Modal'
import { useBack } from '../ui/back'
import { hold } from '../ui/pause'
import { useTop } from '../ui/top'

const pct = (c: number, t: number) => (t > 0 ? `${Math.round((c / t) * 100)}%` : '—')
/** Продолжаем начатое; закончил сегодня и не закрыл итог — показываем его; иначе сначала выбор, какое занятие. */
function begin(): TrainingData {
  const t = getTraining()
  const s = t.session
  return activeTrain(t) || (s && isFinished(s) && s.startedOn === today()) ? t : { ...t, session: null }
}
const sessionOf = (t0: TrainingData, plan: string[], format?: 'short'): TrainingData => {
  const t = arm(t0, plan[0] as string)
  return { ...t, session: newSession('train', today(), Math.random().toString(36).slice(2, 8), plan, t, format) }
}
/** Новый план. В сохранение не пишем: занятие начинается с первого ответа. */
function make(t: TrainingData, format?: 'short'): TrainingData {
  const save = getSave()
  const plan = PLAN_OVERRIDE ? PLAN_OVERRIDE.slice(0, format ? 2 : undefined) : format ? pickShort(t, weakTask(t, save.days, today()), Math.random) : pickPlan(t, Math.random)
  return sessionOf(t, plan, format)
}
/** Короткая сразу после подбора: первым — взятое задание, второе — известное или из другой группы, без пропущенных. */
const afterFit = (t: TrainingData, x: FitNext): TrainingData => sessionOf(t, x.second ? [x.first, x.second] : pickShort(t, x.first, Math.random, x.avoid), 'short')

/** «37 из 40» и «уровень 7» не разрываем на две строки. */
const glue = (x: string): string => x.replace(/(\d+) из (\d+)/g, '$1\u00a0из\u00a0$2').replace(/(уровень|уровне) (\d+)/gi, '$1\u00a0$2')
/** Сколько дней не предлагать «сложнее» после отказа. */
const FIT_QUIET = 7
/** Блоки без единой ошибки, по которым ещё есть куда подбирать: до двух, в порядке занятия. */
function tooEasy(t: TrainingData, log: BlockLog[]): BlockLog[] {
  const quiet = (id: string) => { const d = t.fitNo[id]; return !!d && today() < addDays(d, FIT_QUIET) }
  return log.filter((l) => l.total >= 10 && l.correct === l.total && l.task !== 'palace' && !t.trials[l.task] && !atTop(fitBase(t, l.task)) && !quiet(l.task)).slice(0, 2)
}

/** «Завершить занятие» обратно не отменить, поэтому сначала спрашиваем. */
function EndAsk({ onYes, onNo }: { onYes: () => void; onNo: () => void }) {
  useBack(onNo)
  useEffect(() => hold(), [])
  return (
    <Modal onClose={onNo} testId="end-dialog">
      <h2 id="exit-title">Завершить занятие?</h2>
      <p>Пройденное сохранится, но продолжить это занятие потом не получится.</p>
      <button className="btn" onClick={onNo}>Не завершать</button>
      <button className="btn secondary" data-testid="end-yes" onClick={onYes}>Завершить</button>
    </Modal>
  )
}

type Phase = 'choose' | 'intro' | 'howto' | 'play' | 'summary' | 'fit'

/** Тренировка: полная — 4 блока по 5–7 минут с паузой между ними, короткая — два задания минут на пять. Ход пишется после каждого ответа. */
export function Training({ onExit, onReview }: { onExit: () => void; onReview: (m: Miss) => void }) {
  const [t, setT] = useState<TrainingData>(begin)
  const ref = useRef(t)
  const s0 = t.session
  const [phase, setPhase] = useState<Phase>(() => (!s0 ? 'choose' : isFinished(s0) ? 'summary' : 'intro'))
  useTop(phase)
  /** Последнее решение «лесенки» простыми словами. */
  const [note, setNote] = useState<{ task: string; text: string } | null>(null)
  /** Занятие, которое завершили раньше: в сохранении его уже нет, показываем только итог. */
  const [ended, setEnded] = useState<TrainSession | null>(null)
  /** В итоге развёрнуто «Как менялся уровень» этого задания. */
  const [opened, setOpened] = useState('')

  /** Одно задание можно заменить до начала занятия; второй раз — уже нет. */
  const [swapped, setSwapped] = useState(false)

  /** Какие задания отметить в подборе. */
  const [pre, setPre] = useState<string[]>([])
  /** Спрашиваем, точно ли завершить занятие совсем. */
  const [ending, setEnding] = useState(false)

  const update = useCallback((nt: TrainingData, ev?: Event) => { ref.current = nt; setT(nt); setTraining(nt, false, ev) }, [])

  const s = t.session
  const task = s ? taskOf(s) : ''
  const level = s ? playLevel(t, task) : 1
  const rounds = s ? setRounds(task, level) : 0

  const onAnswer = useCallback((ok: boolean) => {
    const cur = ref.current
    if (!cur.session) return
    const r = setRounds(taskOf(cur.session), playLevel(cur, taskOf(cur.session)))
    const nt = trainAnswer({ ...cur, session: recordAnswer(cur.session, ok, r) })
    ref.current = nt
    setT(nt)
  }, [])
  /** Ход «Дворца» внутри маршрута. Первый принятый ответ уже начинает занятие, хотя в подход ответы уйдут все вместе. */
  const onPalace = useCallback((pl: PalaceSave) => {
    const cur = ref.current
    if (!cur.session) return
    const nt = { ...cur, session: { ...cur.session, palace: pl } }
    if (pl.results.length > (cur.session.palace?.results.length ?? 0)) { const x = trainAnswer(nt); ref.current = x; setT(x) } else update(nt)
  }, [update])

  const onSetDone = useCallback(() => {
    const cur = ref.current
    if (!cur.session || cur.session.done < setRounds(taskOf(cur.session), playLevel(cur, taskOf(cur.session)))) return // второй сигнал конца: этот подход уже закрыт
    const out = completeSet(cur, today(), SHORT, !!getSave().days[today()])
    const trial = cur.trials[out.task]
    const evs: Event[] = []
    if (trial?.pt && out.tried && out.decided) evs.push(fitCheck(out.decided.correct, out.decided.total))
    else if (trial?.pt && !out.training.trials[out.task]) evs.push(fitDropped(1)) // дорос до предложенного уровня сам
    if (out.sessionFinished && cur.session?.pt === 1) evs.push(run(cur.session.format === 'short' ? 'short' : 'full', 'done'))
    update(out.training, both(...evs))
    if (out.decided) setNote({ task: out.task, text: ladderNote(out.decided, out.tried) })
    setPhase(out.sessionFinished ? 'summary' : out.blockFinished ? 'intro' : 'play')
  }, [update])

  // Вышли, когда последний ответ подхода уже дан, — подход закрываем сразу при возврате.
  useEffect(() => {
    const cur = ref.current
    if (phase === 'play' && cur.session && cur.session.done >= setRounds(taskOf(cur.session), playLevel(cur, taskOf(cur.session)))) onSetDone()
  }, [phase, onSetDone])

  // «Продолжить позже»: до первого ответа сохранять нечего, пустое занятие просто исчезает
  const leave = () => {
    const saved = getTraining()
    if (saved.session && isEmptyStart(saved.session)) setTraining({ ...saved, session: null })
    onExit()
  }
  /** Собрать план, но ещё не сохранять. */
  const plan = (nt: TrainingData) => { ref.current = nt; setT(nt) }
  const choose = (format?: 'short') => { plan(make(ref.current, format)); setPhase('intro') }
  const swap = (i: number) => { plan(swapTask(ref.current, i, Math.random)); setSwapped(true) }
  const onMiss = (m: Pick<Miss, 'count' | 'next' | 'late' | 'picked' | 'gen'>) => addMiss({ ...m, date: today(), from: 'train', level })
  const finishEarly = () => {
    const cur = ref.current.session
    if (!cur) return
    setTraining(endEarly(ref.current), false, cur.pt === 1 ? run(cur.format === 'short' ? 'short' : 'full', 'early') : undefined)
    setEnding(false)
    setEnded(cur)
  }
  const askEnd = ending && <EndAsk onYes={finishEarly} onNo={() => setEnding(false)} />
  /** Убрать предложение подбора: сохранённый уровень и так прежний. План, если он открыт, остаётся. */
  const dropTrial = (id: string) => {
    const cur = ref.current
    const nt = cancelTrial(cur, id)
    if (nt === cur) return
    ref.current = nt
    setT(nt)
    setTraining({ ...nt, session: nt.session && !isEmptyStart(nt.session) ? nt.session : null }, false, cur.trials[id]?.pt ? fitDropped(1) : undefined)
  }
  /** Варианты ответа изменились, но игрок всё равно пробует этот уровень. */
  const tryTrial = (id: string) => {
    const nt = keepTrial(ref.current, id)
    ref.current = nt
    setT(nt)
    setTraining({ ...nt, session: nt.session && !isEmptyStart(nt.session) ? nt.session : null })
  }
  const openFit = (tasks: string[]) => { setPre(tasks); setPhase('fit') }

  if (phase === 'fit') {
    const planned = s && isEmptyStart(s) ? s : null // пришли из готового плана — вернёмся в него же
    const saveFit = (list: Parameters<typeof accept>[1]): boolean => {
      const nt = accept(ref.current, list)
      const { session: _s, ...rest } = nt
      void _s
      if (!acceptTraining({ ...rest, session: null }, list.map((x) => x.id))) return false
      plan({ ...getTraining(), session: planned })
      return true
    }
    const go = (next: FitNext | null) => {
      const cur = ref.current
      if (planned) {
        const first = planned.plan[0] as string
        const nt = arm(cur, first)
        plan({ ...nt, session: { ...planned, blockFrom: playLevel(nt, first) } })
        setPhase('intro')
      } else if (next) { plan(afterFit(cur, next)); setPhase('intro') } else setPhase('choose')
    }
    return <Fit t={t} pre={pre} planned={planned?.plan ?? null} back={() => setPhase(planned ? 'intro' : 'choose')} onAccept={saveFit} onTry={go} />
  }

  const fin = ended ?? (phase === 'summary' ? s : null)
  if (fin) {
    const close = () => { if (!ended) update({ ...ref.current, session: null }); onExit() }
    const total = fin.log.reduce((a, l) => a + l.total, 0)
    const correct = fin.log.reduce((a, l) => a + l.correct, 0)
    const pose = poseFor(total ? correct / total : null)
    const n = fin.log.length
    const short = fin.format === 'short'
    const miss = missToReview(getSave().misses, today(), 1, 'train')
    const now = ended ? getTraining() : t
    const easy = tooEasy(now, fin.log)
    const fact = factLine(now, fin.log)
    // «Готово» при предложении подобрать сложнее — отказ: неделю по этим заданиям не напоминаем.
    const done = () => {
      if (easy.length > 0) { const nt = { ...(ended ? getTraining() : ref.current), fitNo: { ...ref.current.fitNo, ...Object.fromEntries(easy.map((l) => [l.task, today()])) } }; ref.current = nt; setTraining(nt) }
      close()
    }
    const harder = () => {
      const nt = { ...(ended ? getTraining() : ref.current), session: null }
      update(nt)
      setEnded(null)
      openFit(easy.map((l) => l.task))
    }
    return (
      <main className="screen" data-testid="train-summary">
        <div className="score scene-card" data-testid="train-verdict">
          {pose && <Mascot pose={pose === 'wink' ? 'train' : pose} size={96} className="mascot-result" />}
          <div>
            <h2>{short && !ended ? 'Короткая тренировка' : 'Тренировка'}</h2>
            <p className={ended ? '' : 'total'}>{ended ? `Готово ${n} из ${fin.plan.length}` : glue(`${correct} из ${total}`)}</p>
          </div>
        </div>
        {ended && <p>{n > 0 ? 'Пройденные блоки сохранены, уровни тоже. Полной тренировкой это не считаем.' : 'Ни один блок не закончен. Уровни за законченные подходы сохранены.'}</p>}
        {!ended && short && <p>Короткие занятия считаю отдельно от полных.</p>}
        <ul className="rows">
          {fin.log.map((l) => {
            const { text, more } = resultLine(now, l, easy.includes(l))
            const on = opened === l.task
            return (
              <li key={l.task} data-testid={`result-${l.task}`}>
                <b>{TITLE[l.task]} · {l.correct} из {l.total}</b>
                <span>{glue(text)}</span>
                {more.length > 0 && <button className="link" aria-expanded={on} onClick={() => setOpened(on ? '' : l.task)}>Как менялся уровень {on ? '▴' : '▾'}</button>}
                {on && more.map((x, i) => <span key={i}>{stepText(x)}</span>)}
              </li>
            )
          })}
        </ul>
        {fact && <p data-testid="train-fact">{fact}</p>}
        {easy.length === 0 && <p className="hint">Уровень здесь — про сами задания игры. Как идёт дело, видно в «Моём пути».</p>}
        <div className="foot">
        {miss && <button className="btn secondary" data-testid="review-start" onClick={() => { if (!ended) update({ ...ref.current, session: null }); onReview(miss) }}>Разобрать ошибку, около минуты</button>}
        {easy.length > 0 && <button className="btn" data-testid="fit-offer" onClick={harder}>{easy.length === 1 ? `Подобрать уровень ${LEVEL_OF[(easy[0] as BlockLog).task]}` : 'Подобрать уровни'}</button>}
        <button className={easy.length > 0 ? 'btn secondary' : 'btn'} onClick={done}>Готово</button>
        </div>
      </main>
    )
  }

  if (phase === 'choose') {
    const miss = missToReview(getSave().misses, today(), 7)
    const weak = weakTask(t, getSave().days, today())
    const trials = POOL.filter((id) => t.trials[id])
    return (
      <main className="screen block-intro" data-testid="train-choose">
        <Head label="Тренировка" onBack={onExit} />
        <Scene className="slim" pose="train" title="Сколько есть времени?"><p>Сложность подстроится под тебя.</p></Scene>
        <ul className="sets">
          <li><button className="set-btn" data-testid="format-short" onClick={() => choose('short')}><b>Короткая</b><span className="hint small">Около 5 минут: два задания.{weak ? ` Начнём с «${TITLE[weak]}»: там недавно были ошибки.` : ''}</span></button></li>
          <li><button className="set-btn" data-testid="format-full" onClick={() => choose()}><b>Полная</b><span className="hint small">20–25 минут: четыре блока с паузами. Идёт в дни тренировок.</span></button></li>
          <li><button className="set-btn slim" data-testid="fit-open" onClick={() => openFit([])}><b>Подобрать уровень <span className="nowrap">· 1–3 мин</span></b></button></li>
          {miss && <li><button className="set-btn" data-testid="review-start" onClick={() => onReview(miss)}><b>Разобрать ошибку</b><span className="hint small">Около минуты: один приём и три похожих примера, без зачёта.</span></button></li>}
        </ul>
        {trials.length > 0 && (
          <section className="chart-card" data-testid="fit-trials">
            <h3>Уровни на пробу</h3>
            <ul className="plan-rows roomy trial-rows">
              {trials.map((id) => {
                const x = t.trials[id]
                if (!x) return null
                return (
                  <li key={id}>
                    <span>{TITLE[id]}: {x.stale ? `уровень изменился, теперь ${levelOf(t, id)}. Подбор был на ${x.q}` : `на пробу ${x.q}, сохранён ${x.s}`}</span>
                    {x.stale && <button className="link" onClick={() => update(renewTrial(ref.current, id))}>Всё равно пробуем</button>}
                    {!x.stale && <button className="link" data-testid={`try-${id}`} aria-label={`Попробовать уровень ${x.q}: ${TITLE[id]}`} onClick={() => { plan(afterFit(ref.current, { first: id, second: null, avoid: [], choice: null })); setPhase('intro') }}>Попробовать {x.q}</button>}
                    {!trialBegun(t, id) && <button className="link" aria-label={`Отменить подбор: ${TITLE[id]}`} onClick={() => dropTrial(id)}>Отменить</button>}
                  </li>
                )
              })}
            </ul>
          </section>
        )}
        <TrainDetails rerender={() => { ref.current = { ...ref.current, days: getTraining().days }; setT(ref.current) }} />
      </main>
    )
  }

  if (!s) return null
  const key = HOWTO_OF[task] as string
  const label = `Блок ${s.block + 1} из ${s.plan.length} · ${TITLE[task]}`

  if (phase === 'intro') {
    const prev = s.log[s.log.length - 1]
    const trial = t.trials[task]
    const asks = !!trial?.on && trialChanged(t, task)
    /** Блок уже начат: вышли посреди него. Сразу в задание на время не бросаем. */
    const mid = s.done > 0 || s.set > 0 || !!s.palace
    return (
      <main className="screen block-intro" data-testid="block-intro">
        <Head label="Тренировка" onBack={leave} text="Выйти" />
        <ol className="steps" aria-label={`Блок ${s.block + 1} из ${s.plan.length}`}>
          {s.plan.map((_, i) => <li key={i} className={i < s.block ? 'done' : i === s.block ? 'now' : ''} />)}
        </ol>
        {prev && <p className="notice" data-testid="prev-block">{note?.task === prev.task ? 'Пауза. Передохни, время не идёт.' : `Пауза. Прошлый блок: ${TITLE[prev.task]}, верных ${pct(prev.correct, prev.total)}.`}</p>}
        {note && <p className="ladder-note" data-testid="ladder-note">{TITLE[note.task]}: {note.text}</p>}
        <section className="block-card">
          <p className="hint" data-testid="block-count">Блок {s.block + 1} из {s.plan.length}</p>
          <h2>{TITLE[task]}</h2>
          <div className="example" aria-hidden="true">{HOWTO[key]?.example}</div>
          <p>{s.format === 'short' ? 'Пара коротких подходов.' : `Около ${BLOCK_MINUTES[task] ?? 5} минут.`} {trial?.on ? '' : `Твой уровень в этом задании: ${level} из 20.`}</p>
        </section>
        {asks && trial && (
          <div className="notice" data-testid="fit-changed">
            <p>Варианты ответа изменились. Попробуем уровень {trial.q}?</p>
            <button className="btn" onClick={() => tryTrial(task)}>Попробовать {trial.q}</button>
            <button className="btn secondary" onClick={() => dropTrial(task)}>Остаться на {trial.s}</button>
          </div>
        )}
        {trial?.on && !asks && (
          <div className="notice" data-testid="fit-trial">
            <p>Пробуем уровень {trial.q}. {trial.fresh ? `Обычный старт — ${trial.s}.` : `До подбора был ${trial.s}.`}</p>
            {!trialBegun(t, task) && <button className="link" onClick={() => dropTrial(task)}>Вернуть {trial.s}</button>}
          </div>
        )}
        {trial && !trial.on && !trial.stale && <p className="notice" data-testid="fit-later">Сначала закончим начатый уровень. Уровень {trial.q} из подбора — со следующего блока.</p>}
        {isEmptyStart(s) && !PLAN_OVERRIDE && (
          <section className="chart-card" data-testid="plan">
            <h3>В этом занятии</h3>
            <ul className="plan-rows">
              {s.plan.map((id, i) => <li key={id}><span>{i + 1}. {TITLE[id]}</span>{!swapped && <button className="link" aria-label={`Заменить «${TITLE[id]}»`} onClick={() => swap(i)}>Заменить</button>}</li>)}
            </ul>
            {!swapped && <p className="hint small">Одно задание можно заменить.</p>}
            <button className="link" data-testid="fit-plan" onClick={() => openFit(s.format === 'short' && !s.plan.includes('palace') ? s.plan : [])}>Подобрать уровни</button>
          </section>
        )}
        <div className="foot">
        {!asks && <button className="btn" onClick={() => { setPhase(getSave().seenHowTo[key] ? 'play' : 'howto') }}>{mid ? 'Продолжить' : 'Начать блок'}</button>}
        {(s.block > 0 || mid) && (
          <>
            <button className="btn secondary" onClick={leave}>Продолжить позже</button>
            <button className="link" onClick={() => setEnding(true)}>Завершить занятие</button>
          </>
        )}
        </div>
        {askEnd}
      </main>
    )
  }
  if (phase === 'howto') return <HowTo onBack={leave} keyName={key} onOk={() => { patch({ seenHowTo: { ...getSave().seenHowTo, [key]: true } }); setPhase('play') }} />

  const k = `${s.block}-${s.set}`
  /** Минута «Дворца» идёт по часам, даже если игра свёрнута: так и пишем. */
  const waiting = task === 'palace' && s.palace?.phase === 'wait'
  const p = { startAt: s.done, onAnswer, onDone: onSetDone }
  const common = { seed: seedOf(s), level, rounds }
  let body
  if (task === 'find') body = <FindTask key={k} {...p} date={common.seed} level={level} rounds={rounds} />
  else if (task === 'blink') body = <BlinkTask key={k} {...p} date={common.seed} level={level} rounds={rounds} />
  else if (task === 'count') body = <CountTask key={k} {...p} gen={countGen(t)} date={common.seed} level={level} rounds={rounds} onMiss={(q, x) => onMiss({ late: x === null, picked: x === null ? null : String(x), count: q, gen: countGen(t) })} />
  else if (task === 'shift') body = <ShiftTask key={k} {...p} {...common} />
  else if (task === 'next') body = <NextTask key={k} {...p} {...common} onMiss={(q, x) => onMiss({ late: false, picked: x, next: q })} />
  else if (task === 'order') body = <OrderTask key={k} {...p} {...common} />
  else body = <PalaceTask key={k} {...p} {...common} saved={s.palace} onSave={onPalace} />

  return (
    <Play data-testid="training-play" data-task={task}>
      <Bar label={label} steps={s.plan.length} current={s.block} onExit={leave} what="тренировки" timed={task !== 'next'} {...(waiting ? { awayNote: 'Минута «Дворца» идёт и без тебя: предметы спросим, когда она кончится.', note: 'Прогресс сохранится. Минута «Дворца» идёт дальше: вернёшься — спросим предметы.' } : {})} finish={{ label: 'Завершить занятие совсем', onClick: () => setEnding(true) }} />
      {askEnd}
      <p className={note?.task === task ? 'level-chip noted' : 'level-chip'} data-testid="level-chip">Уровень {level}{t.trials[task]?.on ? ' · проба' : ''}</p>
      {note && note.task === task && <p className="ladder-note" data-testid="ladder-note" role="status">{note.text}</p>}
      {body}
    </Play>
  )
}
