import { useEffect, useRef, useState } from 'react'
import { CONFIG } from '../config'
import { longDate, plural } from '../lib/dates'
import { POS_LABEL, backOf, choiceAllowed, flagEmoji, flagsWork, frontOf, loadDeck, type Deck, type Item } from '../lib/deck'
import {
  SET_HINT, SET_IDS, SET_SIZE, SET_TITLE, dayCounts, directionOf, doneToday, dueCards, learnedCount, makeChoice, nextDueDate, pickNew, tomorrowCount, unseenOf,
  wantsChoice, type ChoiceQuestion, type Dir, type SetId,
} from '../lib/piggy'
import { GOOD_SHARE } from '../lib/score'
import { Mascot } from '../Mascot'
import { IDLE_MS, piggyTime, queueStart } from '../lib/pilot'
import { answerPiggy, FORCE_CHOICE, guessPiggy, getSave, setPiggySets, today, track } from '../state'
import { Bar } from '../ui/Bar'
import { feedback } from '../ui/feedback'
import { usePaused } from '../ui/pause'
import { cardsWord, learnedLine } from './cards-text'

/** Что показываем: новая карточка — «Знакомство» (обе стороны сразу), повторение — вспоминание или выбор из 4. */
interface Entry { item: Item; isNew: boolean; dir: Dir; choice: ChoiceQuestion | null }
type Phase = 'hub' | 'loading' | 'play' | 'done'

/** Какие карточки на сегодня: сначала повторения (самые давние), потом новые поочерёдно из выбранных наборов; лимиты дня — из CONFIG.
 *  `onlyRepeat` — «Только повторение»: новых не показываем, их место на сегодня остаётся. */
function buildQueue(decks: Record<SetId, Deck | undefined>, onlyRepeat: boolean): Entry[] {
  const save = getSave()
  const date = today()
  const sets = save.piggy.sets.filter((s) => decks[s])
  const left = dayCounts(save.cards, { ...save.piggy, sets }, date, unseenOf(save.cards))
  const entries: Entry[] = []
  const make = (item: Item, c: ReturnType<typeof dueCards>[number] | undefined): Entry => {
    const dir = directionOf(c?.seen ?? 0)
    let choice: ChoiceQuestion | null = null
    const deck = decks[item.set] as Deck
    if (c && wantsChoice(c, date, FORCE_CHOICE) && choiceAllowed(item, dir, deck.items)) {
      const pool = deck.items.map((o) => ({ text: backOf(o, dir), ...(o.group ? { group: o.group } : {}) }))
      choice = makeChoice(backOf(item, dir), pool, item.group, `${item.id}:${date}:${c.seen}`)
    }
    return { item, isNew: !c, dir, choice }
  }
  for (const c of dueCards(save.cards, sets, date).slice(0, left.reviews)) {
    const item = decks[c.set]?.byId.get(c.id)
    if (item) entries.push(make(item, c))
  }
  const order = { words: decks.words?.order ?? [], countries: decks.countries?.order ?? [] }
  const seen = new Set(save.cards.map((c) => c.id))
  for (const id of pickNew(order, seen, sets, onlyRepeat ? 0 : left.news)) {
    const item = (decks.words?.byId.get(id) ?? decks.countries?.byId.get(id)) as Item | undefined
    if (item) entries.push(make(item, undefined))
  }
  return entries
}

function Flag({ iso }: { iso: string }) {
  if (!flagsWork()) return null // флаг — дополнение: без него карточка работает так же
  return <span className="pflag" aria-hidden="true" data-testid="pflag">{flagEmoji(iso)}</span>
}

function Face({ item, dir, back }: { item: Item; dir: Dir; back: boolean }) {
  const text = back ? backOf(item, dir) : frontOf(item, dir)
  // Флаг стоит рядом с названием страны: на лицевой стороне — когда страну называем, на обратной — когда её угадывали.
  const flagHere = item.iso && ((dir === 'fwd' && !back) || (dir === 'rev' && back))
  const wordFront = item.pos && dir === 'fwd' && !back
  return (
    <div className="pface" data-testid={back ? 'piggy-back' : 'piggy-front'}>
      {flagHere && item.iso && <Flag iso={item.iso} />}
      <span className="ptext">{text}</span>
      {wordFront && <span className="hint small">{POS_LABEL[item.pos as string] ?? ''}</span>}
    </div>
  )
}

function Extra({ item }: { item: Item }) {
  if (item.example) return <p className="pextra" lang="en">«{item.example}»</p>
  if (item.note) return <p className="pextra">{item.note}</p>
  return null
}

const KIND: Record<SetId, Record<Dir, string>> = {
  words: { fwd: 'Слово → перевод', rev: 'Перевод → слово' },
  countries: { fwd: 'Страна → столица', rev: 'Столица → страна' },
}

/** Время в Копилке для «Итогов теста»: только на видимых карточках, самое большее минута ожидания подряд; после простоя — новое занятие.
 *  `step` меняется с каждым действием игрока. Без теста ничего не записывается. */
function usePiggyTime(step: string): void {
  const paused = usePaused()
  const idle = useRef(true) // первая карточка и действие после простоя начинают новое занятие
  const ended = useRef(0) // когда закончился прошлый отрезок: долго не было в игре или стояла пауза — занятие новое
  useEffect(() => {
    if (paused) return
    let on = false
    let left = IDLE_MS
    let t0 = 0
    const begin = () => {
      if (Date.now() - ended.current >= IDLE_MS) { idle.current = true; left = IDLE_MS }
      if (left > 0) { on = true; t0 = performance.now() }
    }
    const add = () => {
      if (!on) return
      on = false
      const ms = Math.min(left, performance.now() - t0)
      left -= ms
      track(piggyTime(ms, idle.current))
      idle.current = left <= 0
      ended.current = Date.now()
    }
    const v = () => { if (document.visibilityState === 'hidden') add(); else if (!on) begin() }
    if (document.visibilityState === 'visible') begin()
    document.addEventListener('visibilitychange', v)
    globalThis.addEventListener('pagehide', add)
    return () => { document.removeEventListener('visibilitychange', v); globalThis.removeEventListener('pagehide', add); add() }
  }, [step, paused])
}

function Play({ queue, before, later, onDone, onExit }: { queue: Entry[]; before: number; later: number; onDone: (hard: Item[]) => void; onExit: () => void }) {
  const [i, setI] = useState(0)
  const [shown, setShown] = useState(false)
  const [picked, setPicked] = useState<number | null>(null)
  const [wink, setWink] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])
  useEffect(() => track(queueStart(later)), [later])
  usePiggyTime(`${i}:${shown}:${picked}`)

  const e = queue[i] as Entry
  /** Не вспомнил или угадал: эти слова назовём в итоге. */
  const hard = useRef<Item[]>([])
  const next = (ok: boolean) => {
    if (!ok) hard.current = [...hard.current, e.item]
    if (ok && !e.isNew) { setWink(true); clearTimeout(timer.current); timer.current = setTimeout(() => setWink(false), 900) }
    if (i + 1 >= queue.length) { onDone(hard.current); return }
    setI(i + 1); setShown(false); setPicked(null)
  }
  const selfAnswer = (ok: boolean) => { answerPiggy(e.item.id, e.item.set, ok); next(ok) }
  const choose = (k: number) => {
    if (picked !== null || !e.choice) return
    const ok = k === e.choice.correct
    feedback(ok)
    setPicked(k)
    answerPiggy(e.item.id, e.item.set, ok, 'pick')
  }
  const guess = () => { guessPiggy(e.item.id); next(false) }

  const answered = picked !== null
  const kind = e.isNew ? 'intro' : e.choice ? 'choice' : 'self'
  return (
    <main className="screen piggy-play">
      <Bar label={`Карточка ${before + i + 1} из ${before + queue.length}`} steps={before + queue.length} current={before + i} onExit={onExit} what="Копилки" note="Ответы сохраняются сразу: продолжишь с того места, где остановился." />
      <section className="pcard" data-testid="piggy-card" data-kind={kind} data-new={e.isNew ? '1' : '0'} data-dir={e.dir}>
        <div className="pcard-top">
          <span className="eyebrow">{e.isNew ? 'Знакомство' : 'Повторение'}</span>
          <Mascot pose={wink ? 'wink' : 'hero'} size={40} className="pcard-hero" />
        </div>
        <p className="hint small">{KIND[e.item.set][e.dir]}{e.choice ? ' · выбор' : ''}</p>
        <Face item={e.item} dir={e.dir} back={false} />

        {e.isNew ? (
          <>
            <div className="pdivider" />
            <Face item={e.item} dir={e.dir} back />
            <Extra item={e.item} />
            <p className="hint small">Новая карточка. Вспоминать её спросим в следующий раз.</p>
            <button className="btn" data-testid="piggy-memo" onClick={() => selfAnswer(true)}>Запомнил</button>
          </>
        ) : e.choice ? (
          <>
            <ul className="popts" data-testid="piggy-options">
              {e.choice.options.map((o, k) => (
                <li key={o}>
                  <button className={`opt ${answered ? (k === (e.choice as ChoiceQuestion).correct ? 'good' : k === picked ? 'bad' : '') : ''}`} disabled={answered} onClick={() => choose(k)}>{o}</button>
                </li>
              ))}
            </ul>
            {answered && (
              <>
                <p className="hint small" role="status">{picked === e.choice.correct ? 'Верно. Если угадал — спросим завтра, ступень останется прежней' : 'Не то. Вернётся завтра'}</p>
                <Extra item={e.item} />
                {e.item.iso && e.dir === 'rev' && <Flag iso={e.item.iso} />}
                <div className={`pbuttons ${picked === e.choice.correct ? 'two' : ''}`}>
                  {picked === e.choice.correct && <button className="btn secondary outlined" data-testid="piggy-guess" onClick={guess}>Угадал</button>}
                  <button className="btn" data-testid="piggy-next" onClick={() => next(picked === (e.choice as ChoiceQuestion).correct)}>{i + 1 >= queue.length ? 'Готово' : 'Дальше'}</button>
                </div>
              </>
            )}
          </>
        ) : !shown ? (
          <button className="btn" data-testid="piggy-show" onClick={() => setShown(true)}>Показать</button>
        ) : (
          <>
            <div className="pdivider" />
            <Face item={e.item} dir={e.dir} back />
            <Extra item={e.item} />
            <div className="pbuttons">
              <button className="btn" data-testid="piggy-know" onClick={() => selfAnswer(true)}>Вспомнил</button>
              <button className="btn secondary outlined" data-testid="piggy-dont" onClick={() => selfAnswer(false)}>Не вспомнил</button>
            </div>
          </>
        )}
      </section>
    </main>
  )
}

export function Piggy({ onExit }: { onExit: () => void }) {
  const [phase, setPhase] = useState<Phase>('hub')
  const [queue, setQueue] = useState<Entry[]>([])
  const [before, setBefore] = useState(0)
  /** Сколько карточек не поместилось в дневной лимит, когда начали. */
  const [later, setLater] = useState(0)
  /** Сколько раз подряд набор не загрузился. */
  const [fails, setFails] = useState(0)
  const loading = useRef(false)
  const [hard, setHard] = useState<Item[]>([])
  const what = useRef<HTMLHeadingElement>(null)
  const save = getSave()
  const date = today()
  const sets = save.piggy.sets
  const counts = dayCounts(save.cards, save.piggy, date, unseenOf(save.cards))
  const total = counts.reviews + counts.news
  const words = learnedCount(save.cards, 'words')
  const countries = learnedCount(save.cards, 'countries')
  const next = nextDueDate(save.cards, sets, date)
  const d = doneToday(save.piggy, date)

  const toggle = (s: SetId) => { setFails(0); setPiggySets(SET_IDS.filter((x) => (x === s ? !sets.includes(s) : sets.includes(x)))) }
  const start = async (onlyRepeat = false) => {
    if (loading.current) return
    loading.current = true
    setPhase('loading')
    try {
      const loaded = await Promise.all(sets.map(loadDeck))
      const decks: Record<SetId, Deck | undefined> = { words: undefined, countries: undefined }
      sets.forEach((s, k) => { decks[s] = loaded[k] })
      setFails(0)
      const q = buildQueue(decks, onlyRepeat)
      if (q.length === 0) { setPhase('hub'); return }
      const dd = doneToday(getSave().piggy, today())
      setBefore(dd.newDone + dd.revDone)
      setLater(dayCounts(getSave().cards, getSave().piggy, today(), unseenOf(getSave().cards)).later)
      setQueue(q)
      setPhase('play')
    } catch {
      setFails((n) => n + 1)
      setPhase('hub')
    } finally {
      loading.current = false
    }
  }

  if (phase === 'play') {
    return <Play queue={queue} before={before} later={later} onExit={() => setPhase('hub')} onDone={(h) => { setHard(h); setPhase('done') }} />
  }

  if (phase === 'done') {
    // Итог за день целиком (и после продолжения): новые — знакомство, повторения — сколько вспомнил.
    const share = d.revDone ? d.revOk / d.revDone : 1
    const tomorrow = tomorrowCount(save.cards, sets, date)
    const left = counts.reviews + counts.news
    return (
      <main className="screen piggy" data-testid="piggy-done">
        <header className="bar"><button className="link" onClick={() => setPhase('hub')}>Назад</button><span className="bar-label">Копилка</span></header>
        <section className="result-card">
          <Mascot pose={share >= GOOD_SHARE ? 'wink' : 'oops'} size={80} className="mascot-result" />
          <h2>Готово на сегодня</h2>
          <p className="vs" data-testid="piggy-summary">Сегодня: {d.newDone + d.revDone} {cardsWord(d.newDone + d.revDone)}{d.revDone > 0 ? `, из повторений вспомнил ${d.revOk} из ${d.revDone}` : ''}</p>
          <p className="learned" data-testid="piggy-learned">{learnedLine(words, countries)}</p>
          <p className="when" data-testid="piggy-tomorrow">{tomorrow > 0 ? `Завтра вернутся: ${tomorrow} ${cardsWord(tomorrow)}` : next ? `Завтра повторять нечего. Дальше — ${longDate(next).replace(/,.*/, '')}` : 'Завтра повторять нечего, придут новые'}</p>
          {counts.later > 0 && <p className="hint small" data-testid="piggy-later">Ещё {counts.later} оставим до завтра.</p>}
          {left > 0 && <p className="hint small">Ещё можно сегодня: {left} {cardsWord(left)}.</p>}
        </section>
        {hard.length > 0 && (
          <section className="chart-card" data-testid="piggy-hard">
            <h3>Трудные сегодня, вернутся завтра</h3>
            <ul className="chips">{hard.slice(0, 6).map((it) => <li key={it.id}><b>{it.a}</b> — {it.b}</li>)}</ul>
          </section>
        )}
        <button className="btn" onClick={() => setPhase('hub')}>Готово</button>
      </main>
    )
  }

  const first = save.cards.length === 0
  // Нет выбранного набора — сразу показываем наборы: начинать нечего.
  const pickFirst = first || sets.length === 0
  const dayText = [
    total === 0 ? (next ? `Ближайшее повторение: ${longDate(next).replace(/,.*/, '')}.` : '')
      : counts.newMax === 0 ? `Повторений: ${counts.reviews}. Новых сегодня нет: сначала старые.`
      : `Повторений: ${counts.reviews}, новых: ${counts.news}.`,
    counts.later > 0 ? `Ещё ${counts.later} оставим до завтра.` : '',
    counts.newMax > 0 ? `Новых в день не больше ${CONFIG.piggy.maxNew}.` : '',
    d.newDone + d.revDone > 0 ? `Сегодня уже: ${d.newDone} нов., ${d.revDone} повт.` : '',
  ].filter(Boolean).join(' ')
  // Знакомый игрок приходит повторять: день и кнопка — первыми, выбор наборов ниже. Новичок сначала выбирает набор.
  const daily = (
    <>
      {sets.length > 0 && (
        <div className="today-box" data-testid="piggy-counts">
          <p className="when" data-testid="piggy-today">{total > 0 ? `Сегодня ждёт: ${total} ${cardsWord(total)}` : 'На сегодня всё'}</p>
          <p className="hint small">{dayText}</p>
          <p className="learned" data-testid="piggy-learned">{learnedLine(words, countries)}</p>
        </div>
      )}
      {first && sets.length > 0 && <p className="notice" data-testid="piggy-first">Сначала вспомни сам, потом посмотри ответ. Новую карточку покажу сразу целиком, а вспоминать её спрошу в следующий раз.</p>}
      {!first && sets.length > 0 && <p className="sets-now" data-testid="piggy-sets-now"><span>Сегодня · {SET_IDS.filter((x) => sets.includes(x)).map((x) => SET_TITLE[x]).join(' и ')}</span><button className="link" onClick={() => what.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>Изменить</button></p>}
      {fails === 1 && phase !== 'loading' && <p className="notice" role="alert">Не получилось загрузить карточки. Проверь связь и нажми «Начать» ещё раз.</p>}
      {fails > 1 && phase !== 'loading' ? (
        <div className="load-failed" role="alert" data-testid="piggy-failed">
          <p>Не удалось загрузить набор. Проверь связь и открой игру заново.</p>
          <button className="btn" onClick={() => globalThis.location.reload()}>Открыть игру заново</button>
          <button className="btn secondary" onClick={onExit}>К игре</button>
        </div>
      ) : (
        <button className="btn" data-testid="piggy-start" disabled={sets.length === 0 || total === 0 || phase === 'loading'} onClick={() => void start()}>
          {phase === 'loading' ? 'Загружаю карточки…' : sets.length === 0 ? 'Сначала выбери набор' : total === 0 ? 'На сегодня всё' : 'Начать'}
        </button>
      )}
      {counts.reviews > 0 && counts.news > 0 && phase !== 'loading' && fails < 2 && <button className="btn secondary" data-testid="piggy-repeat" onClick={() => void start(true)}>Только повторение</button>}
    </>
  )
  return (
    <main className="screen piggy" data-testid="piggy-hub">
      <header className="bar"><button className="link" onClick={onExit}>Назад</button><span className="bar-label">Копилка</span></header>
      {first ? <p className="lead small">Карточки возвращаются через 1, 3, 7, 14 и 30 дней: так вспоминать проще, чем зубрить за один раз.</p> : !pickFirst && daily}

      <h3 className="sub" ref={what}>Что учить</h3>
      <ul className="sets" aria-label="Наборы">
        {SET_IDS.map((s) => (
          <li key={s}>
            <button className="set-btn" data-testid={`set-${s}`} aria-pressed={sets.includes(s)} onClick={() => toggle(s)}>
              <b>{SET_TITLE[s]}</b>
              <span className="hint small">{SET_SIZE[s]} {s === 'words' ? plural(SET_SIZE[s], 'слово', 'слова', 'слов') : plural(SET_SIZE[s], 'страна', 'страны', 'стран')}: {SET_HINT[s]}</span>
              <span className="hint small">Выучено: {learnedCount(save.cards, s)}</span>
            </button>
          </li>
        ))}
      </ul>
      <p className="hint small">{sets.length === 0 ? 'Выбери набор. Можно оба сразу, переключать можно в любой день.' : 'Можно выбрать оба набора сразу; нажми ещё раз, чтобы убрать.'}</p>

      {pickFirst && daily}
      <p className="hint small">«Выучено» — карточка дошла до коробки «30 дней». Это про карточки в игре, не про жизнь.</p>
    </main>
  )
}
