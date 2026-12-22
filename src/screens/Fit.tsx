import { useCallback, useRef, useState, type ReactNode } from 'react'
import {
  FIT_MAX, FIT_ONE_MS, FIT_PAIR_MS, FIT_WARN_MS, atTop, changed, firstLevel, fitBase, heldChange, makeSeries, runsText, secondLevel, seriesOf, suggest,
  type FitBase, type FitResult, type FitRun, type Series,
} from '../lib/fit'
import { describeLevel } from '../lib/levels'
import { palaceLength } from '../lib/palace'
import { fitNext, fitWords, type FitNext, type Taken } from '../lib/fitPlan'
import { fitDone, fitStart } from '../lib/pilot'
import { HOWTO_OF, POOL, TITLE } from '../lib/tasks'
import { trialBegun } from '../lib/training'
import type { TrainingData } from '../lib/trainTypes'
import { FIT_LIMIT_MS, getSave, track } from '../state'
import { Bar } from '../ui/Bar'
import { useCountdown } from '../ui/pause'
import { Play } from '../ui/Play'
import { BlinkTask } from './BlinkTask'
import { COUNT_GEN } from '../lib/daily'
import { CountTask } from './CountTask'
import { FindTask } from './FindTask'
import { NextTask } from './train/NextTask'
import { OrderTask } from './train/OrderTask'
import { PalaceTask } from './train/PalaceTask'
import { ShiftTask } from './train/ShiftTask'

const RULE: Record<string, string> = {
  count: 'Выбери ответ, пока идёт время.',
  blink: 'Смотри в центр. После вспышки нажми там, где она была.',
  find: 'Запомни фигуры. Потом укажи, где стояла нужная.',
  next: 'Найди правило и выбери продолжение.',
  shift: 'Смотри на правило над карточкой. Выбери образец по цвету или по форме.',
  order: 'Запомни клетки. Повтори прямо или с конца, как написано над полем.',
  palace: 'Представь предмет в каждом месте. Потом минуту решай примеры и вспомни предметы.',
}
const newSeed = (): string => Math.random().toString(36).slice(2, 10)
/** Показ одного места в пробе «Дворца»: иначе маршрут, минута примеров и ответы не помещаются в две минуты. */
const palaceShow = (level: number): number => (palaceLength(level) <= 7 ? 4000 : 3000)

/** Одно задание подбора: одна или две серии и общий предел времени. Сам ничего не записывает — только отдаёт итог. */
function Run({ base, limit, label, step, steps, onEnd, onSkip, onExit }: {
  base: FitBase; limit: number; label: string; step: number; steps: number; onEnd: (r: FitResult) => void; onSkip: () => void; onExit: () => void
}) {
  const { id } = base
  const total = seriesOf(id)
  const [series, setSeries] = useState<Series | null>(() => makeSeries(id, firstLevel(base), newSeed()))
  const [level, setLevel] = useState(() => firstLevel(base))
  const [runs, setRuns] = useState<FitRun[]>([])
  const [count, setCount] = useState(0)
  const [warn, setWarn] = useState(false)
  /** Время идёт с первого показа (у вспышек — когда загрузилась сцена) и до последнего принятого ответа. */
  const [ready, setReady] = useState(id !== 'blink')
  const [last, setLast] = useState(false)
  const answers = useRef<boolean[]>([])
  const held = useRef(true)
  const used = useRef<string[]>(series?.keys ?? [])
  const n = runs.length + 1

  const clock = ready && !last && series !== null
  useCountdown(clock, limit, `fit-${id}`, () => onEnd({ base, runs, q: null }))
  useCountdown(clock && limit > FIT_WARN_MS, Math.max(0, limit - FIT_WARN_MS), `warn-${id}`, () => setWarn(true))

  const onAnswer = useCallback((ok: boolean) => {
    if (id === 'palace') return // у «Дворца» ответы приходят в onSave по одному
    answers.current = [...answers.current, ok]
    setCount(answers.current.length)
    if (series && answers.current.length >= series.n && n >= total) setLast(true)
  }, [id, series, n, total])

  const onDone = () => {
    if (!series) return
    const got = answers.current
    const all = [...runs, { level, ok: got.filter(Boolean).length, n: series.n }]
    if (id === 'shift') held.current = held.current && heldChange(series, got)
    const miss = all.map((r) => r.n - r.ok)
    if (n >= total) { onEnd({ base, runs: all, q: suggest(base, miss[0] as number, miss[1], held.current) }); return }
    const next = secondLevel(base, miss[0] as number)
    answers.current = []
    setCount(0)
    setRuns(all)
    setLevel(next)
    used.current = series.keys
    setSeries(makeSeries(id, next, newSeed(), used.current))
  }

  let body: ReactNode
  if (!series) {
    body = (
      <div className="load-failed" role="alert">
        <p><b>Не получилось собрать примеры</b></p>
        <button className="btn" onClick={() => setSeries(makeSeries(id, level, newSeed(), used.current))}>Повторить</button>
      </div>
    )
  } else {
    const p = { startAt: 0, onAnswer, onDone }
    const k = `${id}-${n}`
    const common = { seed: series.seed, level: series.level, rounds: series.n }
    if (id === 'find') body = <FindTask key={k} {...p} date={series.seed} level={series.level} rounds={series.n} />
    else if (id === 'blink') body = <BlinkTask key={k} {...p} strict onReady={() => setReady(true)} date={series.seed} level={series.level} rounds={series.n} />
    else if (id === 'count') body = <CountTask key={k} {...p} gen={COUNT_GEN} date={series.seed} level={series.level} rounds={series.n} />
    else if (id === 'shift') body = <ShiftTask key={k} {...p} {...common} />
    else if (id === 'next') body = <NextTask key={k} {...p} {...common} />
    else if (id === 'order') body = <OrderTask key={k} {...p} {...common} />
    else body = <PalaceTask key={k} {...p} {...common} trialMs={palaceShow(series.level)} onSave={(s) => { answers.current = s.results; if (s.results.length >= series.n) setLast(true) }} />
  }
  return (
    <Play data-testid="fit-play" data-task={id}>
      <Bar label={label} steps={steps} current={step} onExit={onExit} title="Выйти без изменений?" note="Пробные ответы забудем, уровни останутся прежними." timed pause />
      <p className="level-chip" data-testid="fit-chip">{total > 1 ? `Серия ${n} из ${total} · ` : ''}{id === 'find' && series ? `пример ${Math.min(count + 1, series.n)} из ${series.n} · ` : ''}пробуем уровень {level}</p>
      {body}
      {warn && <p className="hint" role="status" data-testid="fit-warn">Подбор скоро закончится</p>}
      <button className="link fit-skip" onClick={onSkip}>Пропустить задание</button>
    </Play>
  )
}

type Phase = 'pick' | 'ready' | 'play' | 'result'

/** «Подобрать уровень»: выбор одного-двух заданий, короткие серии и рекомендации. До согласия игрока ничего не сохраняется.
 *  `onAccept` записывает выбранное и возвращает false, если телефон не сохранил. */
export function Fit({ t, pre, planned, back, onAccept, onTry }: {
  t: TrainingData
  /** Задания готового плана, если пришли из него и вернёмся в него же. */
  planned: string[] | null
  /** Какие задания отметить сразу. */
  pre: string[]
  /** Куда вернуться без изменений. */
  back: () => void
  onAccept: (list: { id: string; q: number; s: number; fresh: boolean }[]) => boolean
  /** Дальше — обычное занятие, первым идёт взятое задание; null — просто вернуться к тренировке. */
  onTry: (next: FitNext | null) => void
}) {
  const [phase, setPhase] = useState<Phase>('pick')
  const [picked, setPicked] = useState<string[]>(() => pre.filter((id) => !blockedBy(t, id)).slice(0, FIT_MAX))
  /** Что выбрали для подбора; `queue` — что играем сейчас: при «Повторить отдельно» только одно из них. */
  const [tasks, setTasks] = useState<string[]>([])
  const [queue, setQueue] = useState<string[]>([])
  const [k, setK] = useState(0)
  const [results, setResults] = useState<FitResult[]>([])
  const [off, setOff] = useState<string[]>([])
  const [failed, setFailed] = useState(false)
  const [note, setNote] = useState('')
  /** Оба взятых из одной группы: с чего начать. */
  const [lead, setLead] = useState<string | null>(null)
  /** Выбор уже записан: второе нажатие до смены экрана ничего не добавит. */
  const sent = useRef(false)

  const limit = FIT_LIMIT_MS ?? (queue.length > 1 ? FIT_PAIR_MS : FIT_ONE_MS)
  const id = queue[k]
  const fam = (x: string) => getSave().seenHowTo[HOWTO_OF[x] as string] === true

  /** Старт в «Итогах теста» — один на задание за подбор, по первому показу: пропуск на правиле и повтор ничего не меняют. */
  const shown = useRef<string[]>([])
  const show = (x: string | undefined) => { if (x && !shown.current.includes(x)) { shown.current = [...shown.current, x]; track(fitStart) } }
  const play = () => setPhase('play')
  const begin = (list: string[]) => {
    setQueue(list); setK(0); setFailed(false)
    show(list[0])
    // Знакомое задание начинаем сразу; новому и «Дворцу» сначала нужна строка с правилом.
    if (list[0] && fam(list[0]) && list[0] !== 'palace') play()
    else setPhase('ready')
  }
  const start = (list: string[]) => {
    const order = POOL.filter((x) => list.includes(x)).sort((a, b) => list.indexOf(a) - list.indexOf(b))
    shown.current = []
    setTasks(order); setResults([]); setOff([]); setLead(null)
    begin(order)
  }
  const step = (list: FitResult[]) => {
    setResults(list)
    if (k + 1 < queue.length) { show(queue[k + 1]); setK(k + 1); setPhase('ready') }
    else if (list.length === 0) back()
    else setPhase('result')
  }
  const end = (r: FitResult) => { if (r.q !== null) track(fitDone); step(results.some((x) => x.base.id === r.base.id) ? results.map((x) => (x.base.id === r.base.id ? r : x)) : [...results, r]) }

  if (phase === 'pick') {
    const rows = POOL.map((x) => ({ id: x as string, why: blockedBy(t, x), base: fitBase(t, x) }))
    const toggle = (x: string) => {
      setNote('')
      if (picked.includes(x)) { setPicked(picked.filter((y) => y !== x)); return }
      if (picked.length > 0 && (x === 'palace' || picked.includes('palace'))) { setNote('«Дворец» проходит отдельно'); return }
      if (picked.length >= FIT_MAX) { setNote('Сначала убери одно задание'); return }
      setPicked([...picked, x])
    }
    const nothing = pre.length > 0 && pre.every((x) => atTop(fitBase(t, x)))
    return (
      <main className="screen block-intro" data-testid="fit-pick">
        <header className="bar"><button className="link" onClick={back}>Назад</button><span className="bar-label">Подбор уровня</span></header>
        <h2>{nothing ? 'Оставим твои уровни' : 'Что настроим?'}</h2>
        <p className="lead small">{nothing ? 'Ты уже играешь на самой сложной версии этих заданий.' : 'Выбери одно или два задания. У каждого свой уровень. Пробные ответы в зачёт не идут.'}</p>
        <ul className="fit-list">
          {rows.map(({ id: x, why, base }) => (
            <li key={x}>
              <button className="fit-row" data-task={x} aria-pressed={picked.includes(x)} disabled={!!why} onClick={() => toggle(x)}>
                <b>{TITLE[x]}</b>
                <span>{base.fresh ? 'впервые' : `сейчас ${base.s}`}{t.trials[x] && !why ? `, на пробу ${t.trials[x].q}` : ''}{x === 'palace' ? ' · отдельно, до 2 минут' : ''}</span>
                {why && <span className="fit-why">{why}</span>}
              </button>
            </li>
          ))}
        </ul>
        {note && <p className="notice" role="status">{note}</p>}
        <div className="stick"><button className="btn" disabled={picked.length === 0} onClick={() => start(picked)}>Начать подбор</button></div>
        <button className="btn secondary" onClick={back}>{nothing ? 'К тренировке' : 'Пропустить'}</button>
      </main>
    )
  }

  if (phase === 'ready' && id) {
    return (
      <main className="screen howto" data-testid="fit-ready">
        <p className="eyebrow">{k > 0 ? 'Дальше' : 'Подбор уровня'}</p>
        <h2>{TITLE[id]}</h2>
        <p className="lead small">{RULE[id]}</p>
        {id === 'palace' && <p className="hint">В пробе места сменяются быстрее. В тренировке снова будет 5 секунд.</p>}
        <button className="btn" onClick={play}>{fam(id) ? 'Начать' : 'Понятно'}</button>
        <button className="btn secondary" onClick={() => step(results)}>Пропустить</button>
      </main>
    )
  }

  if (phase === 'play' && id) {
    return <Run key={`${id}-${k}`} base={fitBase(t, id)} limit={limit} label={`${TITLE[id]}${queue.length > 1 ? ` · ${k + 1} из ${queue.length}` : ''}`} step={k} steps={queue.length} onEnd={end} onSkip={() => step(results)} onExit={back} />
  }

  // Рекомендации: каждую можно снять. Сохранённые уровни не трогаем — их проверит обычное занятие.
  const offers = results.filter(changed)
  const isOn = (r: FitResult) => !off.includes(r.base.id)
  const chosen = offers.filter(isOn)
  /** Уровень остался прежним, а старая проба ещё ждёт: снимаем её только с ведома игрока. */
  const olds = results.filter((r) => r.q === r.base.s && t.trials[r.base.id])
  const drops = olds.filter(isOn)
  const taken: Taken[] = chosen.map((r) => ({ ...r.base, q: r.q as number }))
  const next = fitNext(tasks, results, taken.map((x) => x.id), lead)
  const accept = () => {
    if (sent.current) return
    const list = [...chosen, ...drops].map((r) => ({ id: r.base.id, q: r.q as number, s: r.base.s, fresh: r.base.fresh }))
    if (list.length > 0 && !onAccept(list)) { setFailed(true); return }
    sent.current = true
    onTry(next)
  }
  const main = failed ? 'Повторить' : planned && chosen.length > 0 ? 'Вернуться к плану' : chosen.length > 0 ? 'Попробовать в тренировке' : drops.length > 0 ? 'Снять пробу' : planned ? 'Вернуться к плану' : 'К тренировке'
  return (
    <main className="screen block-intro" data-testid="fit-result">
      <header className="bar"><span className="bar-label">Подбор уровня</span></header>
      <h2>{offers.length > 0 ? 'С какого уровня начнём?' : 'Оставим твои уровни'}</h2>
      <ul className="fit-list">
        {results.map((r) => {
          const { id: x, s, fresh } = r.base
          const on = !off.includes(x)
          const to = fresh && (r.q ?? s) < s ? `начнём с уровня ${r.q}` : `пробуем ${r.q}`
          const toggle = () => { setFailed(false); setOff(on ? [...off, x] : off.filter((y) => y !== x)) }
          return (
            <li key={x} data-task={x}>
              {changed(r) ? (
                <button className="fit-row" data-testid={`fit-${x}`} aria-pressed={on} onClick={toggle}>
                  <b>{TITLE[x]}</b>
                  <span>{fresh ? 'впервые' : `сейчас ${s}`} → {to}</span>
                  <span>{runsText(r)} {describeLevel(x, r.q as number)}.</span>
                </button>
              ) : olds.includes(r) ? (
                <button className="fit-row" data-testid={`fit-${x}`} aria-pressed={on} onClick={toggle}>
                  <b>{TITLE[x]}</b>
                  <span>Снять пробу уровня {t.trials[x]?.q}?</span>
                  <span>Оставим уровень {s}. {runsText(r)}</span>
                </button>
              ) : (
                <div className="fit-row still" data-testid={`fit-${x}`}>
                  <b>{TITLE[x]}</b>
                  {r.q === null
                    ? <><span>Мало ответов. {fresh ? `Начнём с уровня ${s}.` : `Пока оставим уровень ${s}.`}</span><button className="link" onClick={() => begin([x])}>Повторить отдельно</button></>
                    : <span>{fresh ? `Начнём с уровня ${s}.` : `Оставим уровень ${s}.`} {runsText(r)}</span>}
                </div>
              )}
            </li>
          )
        })}
      </ul>
      {next?.choice && !planned && (
        <section className="fit-lead" data-testid="fit-lead">
          <h3>С чего начнём?</h3>
          {next.choice.map((x) => (
            <button key={x} className="fit-row" aria-pressed={next.first === x} onClick={() => setLead(x)}><b>{TITLE[x]}, уровень {taken.find((y) => y.id === x)?.q}</b></button>
          ))}
        </section>
      )}
      {next && <p className="hint" data-testid="fit-next-text">{fitWords(t, next, taken, planned)}</p>}
      {failed && <p className="notice" role="alert">Не удалось сохранить выбор</p>}
      <button className="btn" onClick={accept}>{main}</button>
      {offers.length + olds.length > 0 && <button className="btn secondary" onClick={back}>Оставить как было</button>}
    </main>
  )
}

/** Почему задание сейчас нельзя выбрать; пустая строка — можно. */
function blockedBy(t: TrainingData, id: string): string {
  if (atTop(fitBase(t, id))) return 'Ты уже играешь на самой сложной версии этого задания'
  if (trialBegun(t, id)) return `Сначала закончим пробу уровня ${t.trials[id]?.q}`
  return ''
}
