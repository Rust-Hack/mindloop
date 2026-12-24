import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { longDate, plural } from '../lib/dates'
import { choiceFor, loadDeck, pairOf, promptOf, type Deck, type Item } from '../lib/deck'
import { hardLeft, isHard, knownFor, metToday, tally, unasked } from '../lib/lesson'
import {
  SET_HINT, SET_IDS, SET_SIZE, SET_TITLE, dayCounts, dirOf, directionOf, doneToday, dueCards, newSets, nextDueDate, pickNew, recalledCount, tomorrowCount, unseenOf,
  wantsChoice, type CardState, type ChoiceQuestion, type Dir, type SetId,
} from '../lib/piggy'
import { GOOD_SHARE } from '../lib/score'
import { Mascot } from '../Mascot'
import { IDLE_MS, piggyTime, queueStart } from '../lib/pilot'
import { answerPiggy, FORCE_CHOICE, getLesson, getSave, guessPiggy, saveLost, setPiggySets, today, track } from '../state'
import { Bar } from '../ui/Bar'
import { useBack } from '../ui/back'
import { feedback } from '../ui/feedback'
import { usePaused } from '../ui/pause'
import { cardsWord } from './cards-text'
import { Context, Extra, Face, Flag } from './piggy/Face'
import { Lesson } from './piggy/Lesson'
import { Practice } from './piggy/Practice'
import { Scene } from '../ui/Scene'
import { Head } from '../ui/Head'
import { useTop } from '../ui/top'

/** Плановое повторение: вспоминание или выбор из 4. */
interface Entry { item: Item; dir: Dir; again: boolean; choice: ChoiceQuestion | null }
type Phase = 'hub' | 'loading' | 'play' | 'lesson' | 'practice' | 'done'
type Items = Record<SetId, Item[]>
type Decks = Partial<Record<SetId, Deck>>
const byBoth = <T,>(f: (s: SetId) => T): Record<SetId, T> => ({ words: f('words'), countries: f('countries') })
const metCount = (cards: CardState[], date: string) => byBoth((s) => metToday(cards, date, [s]).length)

/** Плановые повторения на сегодня: самые давние первыми, не больше дневного лимита. */
function reviewQueue(decks: Decks, sets: SetId[], date: string): Entry[] {
  const save = getSave()
  const left = dayCounts(save.cards, { ...save.piggy, sets }, date, unseenOf(save.cards))
  return dueCards(save.cards, sets, date).slice(0, left.reviews).flatMap((c) => {
    const deck = decks[c.set]
    const item = deck?.byId.get(c.id)
    if (!deck || !item) return []
    const dir = dirOf(c)
    return [{ item, dir, again: c.again === true, choice: wantsChoice(c, date, FORCE_CHOICE) ? choiceFor(item, dir, deck.items, `${item.id}:${date}:${c.seen}`) : null }]
  })
}
function newItems(decks: Decks, sets: SetId[], date: string): Item[] {
  const save = getSave()
  const n = dayCounts(save.cards, { ...save.piggy, sets }, date, unseenOf(save.cards)).news
  const ids = pickNew(byBoth((s) => decks[s]?.order ?? []), new Set(save.cards.map((c) => c.id)), sets, n, metCount(save.cards, date))
  return ids.flatMap((id) => decks.words?.byId.get(id) ?? decks.countries?.byId.get(id) ?? [])
}

/** Время в Копилке для «Итогов теста»: только на видимых карточках, самое большее минута ожидания подряд; после простоя — новое занятие.
 *  `step` меняется с каждым действием игрока. Без теста ничего не записывается. */
function usePiggyTime(step: string): void {
  const paused = usePaused()
  const idle = useRef(true) // первая карточка и действие после простоя начинают новое занятие
  const ended = useRef(0) // когда закончился прошлый отрезок: долго не было в игре или стояла пауза — занятие новое
  useEffect(() => {
    if (paused || !step) return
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

function Play({ queue, day, before, onDone, onExit }: { queue: Entry[]; day: string; before: number; onDone: () => void; onExit: () => void }) {
  const [i, setI] = useState(0)
  const [shown, setShown] = useState(false)
  const [picked, setPicked] = useState<number | null>(null)
  const [wink, setWink] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])
  usePiggyTime(`${i}:${shown}:${picked}`)

  const e = queue[i] as Entry
  /** Карточка, на которую уже ответили и с которой уже ушли: второе нажатие до обновления экрана ничего не делает. */
  const answeredAt = useRef(-1)
  const leftAt = useRef(-1)
  const next = (ok: boolean) => {
    if (leftAt.current === i) return
    leftAt.current = i
    if (ok) { setWink(true); clearTimeout(timer.current); timer.current = setTimeout(() => setWink(false), 900) }
    if (i + 1 >= queue.length) { onDone(); return }
    setI(i + 1); setShown(false); setPicked(null)
  }
  const once = (f: () => void) => { if (answeredAt.current === i) return; answeredAt.current = i; f() }
  const selfAnswer = (ok: boolean) => once(() => { answerPiggy(e.item.id, ok, day); next(ok) })
  const choose = (k: number) => once(() => {
    if (!e.choice) return
    const ok = k === e.choice.correct
    feedback(ok)
    setPicked(k)
    answerPiggy(e.item.id, ok, day, 'pick')
  })
  const guess = () => { if (leftAt.current === i) return; guessPiggy(e.item.id); next(false) }

  const answered = picked !== null
  return (
    <main className="screen piggy-play">
      <Bar label={`Карточка ${before + i + 1} из ${before + queue.length}`} steps={before + queue.length} current={before + i} onExit={onExit} what="Копилки" note="Ответы сохраняются сразу: продолжишь с этого же места." />
      {saveLost() && <p className="notice" role="alert">Сейчас прогресс сохранится только до закрытия игры.</p>}
      <section className="pcard" data-testid="piggy-card" data-kind={e.choice ? 'choice' : 'self'} data-new="0" data-dir={e.dir}>
        <div className="pcard-top">
          <span className="eyebrow">Повторение</span>
          <Mascot pose={wink ? 'wink' : 'hero'} size={40} className="pcard-hero" />
        </div>
        {e.again && <p className="hint small" data-testid="piggy-was-hard">В прошлый раз здесь было трудно.</p>}
        <p className="pprompt" data-testid="piggy-prompt">{promptOf(e.item, e.dir)}</p>
        <Face item={e.item} dir={e.dir} back={false} />
        <Context item={e.item} dir={e.dir} />

        {e.choice ? (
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
                <p className="hint small" role="status">{picked === e.choice.correct ? 'Верно. Если наугад — спросим завтра, ступень останется прежней' : 'Не то. Повторим этот вопрос завтра'}</p>
                <Extra item={e.item} />
                {e.item.iso && e.dir === 'rev' && <Flag iso={e.item.iso} />}
                <div className={`pbuttons ${picked === e.choice.correct ? 'two' : ''}`}>
                  {picked === e.choice.correct && <button className="btn secondary outlined" data-testid="piggy-guess" onClick={guess}>Наугад</button>}
                  <button className="btn" data-testid="piggy-next" onClick={() => next(picked === (e.choice as ChoiceQuestion).correct)}>Дальше</button>
                </div>
              </>
            )}
          </>
        ) : !shown ? (
          <button className="btn pact" data-testid="piggy-show" onClick={() => setShown(true)}>Показать</button>
        ) : (
          <>
            <div className="pdivider" />
            <Face item={e.item} dir={e.dir} back />
            <Extra item={e.item} />
            <div className="pbuttons">
              <button className="btn" data-testid="piggy-know" onClick={() => selfAnswer(true)}>Помню</button>
              <button className="btn secondary outlined" data-testid="piggy-dont" onClick={() => selfAnswer(false)}>Не помню</button>
            </div>
          </>
        )}
      </section>
    </main>
  )
}

/** «2 слова», «1 страна» */
const setWord = (s: SetId, n: number): string => `${n} ${s === 'words' ? plural(n, 'слово', 'слова', 'слов') : plural(n, 'страна', 'страны', 'стран')}`
/** Что завтра спросим: в обратную сторону, только по тем наборам, с которыми знакомился. */
const TOMORROW: Record<SetId, string> = { words: 'английское слово по переводу', countries: 'страну по столице' }

export function Piggy({ onExit }: { onExit: () => void }) {
  const [phase, setPhase] = useState<Phase>('hub')
  useTop(phase)
  /** На какой день собрано занятие: наступила полночь — собираем заново. */
  const [day, setDay] = useState(today())
  const [decks, setDecks] = useState<Decks>({})
  const [items, setItems] = useState<Items>({ words: [], countries: [] })
  const [queue, setQueue] = useState<Entry[]>([])
  const [before, setBefore] = useState(0)
  const [lesson, setLesson] = useState<{ met: Item[]; news: Item[] }>({ met: [], news: [] })
  const [list, setList] = useState<{ item: Item; dir: Dir }[]>([])
  /** Наборы этого занятия: обычно выбранные, но «Проверить сегодняшние слова» берёт и выключенный. */
  const [scope, setScope] = useState<SetId[]>([])
  const [onlyRepeat, setOnlyRepeat] = useState(false)
  /** Сколько раз подряд набор не загрузился. */
  const [fails, setFails] = useState(0)
  const loading = useRef(false)
  const what = useRef<HTMLHeadingElement>(null)
  const save = getSave()
  const date = today()
  const newDay = phase !== 'hub' && phase !== 'loading' && day !== date
  const at: Phase = newDay ? 'hub' : phase
  const sets = save.piggy.sets
  const counts = dayCounts(save.cards, save.piggy, date, unseenOf(save.cards))
  const total = counts.reviews + counts.news
  const next = nextDueDate(save.cards, sets, date)
  const d = doneToday(save.piggy, date)
  const l = getLesson()
  /** Новичок и тот, у кого наборы не выбраны, видят наборы первыми. Решаем при входе: пока человек выбирает, блоки местами не меняются. */
  const setsFirst = () => getSave().cards.length === 0 || getSave().piggy.sets.length === 0
  const [pickFirst, setPickFirst] = useState(setsFirst)
  const hub = () => { setDay(today()); setPickFirst(setsFirst()); setPhase('hub') }
  // Нажал на набор — блок дня над ним стал выше или ниже, а сам набор остаётся под пальцем.
  const above = useRef<HTMLDivElement>(null)
  const held = useRef<{ el: HTMLElement; y: number } | null>(null)
  useLayoutEffect(() => {
    const h = held.current
    held.current = null
    if (!h?.el.isConnected) return
    const off = () => h.el.getBoundingClientRect().top - h.y
    globalThis.scrollBy(0, off())
    // Страница короткая, прокрутить некуда — делаем её выше ровно на столько, сколько не хватило.
    const main = h.el.closest('main')
    const lack = Math.ceil(off())
    if (!main || lack < 1) return
    const spare = globalThis.innerHeight - main.getBoundingClientRect().bottom
    main.style.minHeight = `${main.offsetHeight + Math.max(0, Math.ceil(spare)) + lack}px`
    globalThis.scrollBy(0, off())
  })
  useBack(at === 'done' ? hub : at === 'hub' || at === 'loading' ? onExit : null)
  usePiggyTime(at === 'lesson' && lesson.news.length > 0 ? `${save.cards.length}:${Object.keys(l.first).length}:${Object.keys(l.again).length}:${l.open?.id}` : '')

  const toggle = (s: SetId, el: HTMLElement) => {
    if (above.current) above.current.style.minHeight = `${above.current.offsetHeight}px`
    held.current = { el, y: el.getBoundingClientRect().top }
    setFails(0)
    setPiggySets(SET_IDS.filter((x) => (x === s ? !sets.includes(s) : sets.includes(x))))
  }
  /** Загрузить наборы и открыть то, что соберёт `open`. */
  const load = async (which: SetId[], open: (decks: Decks, date: string) => void) => {
    if (loading.current) return
    loading.current = true
    setPhase('loading')
    try {
      const loaded = await Promise.all(which.map(loadDeck))
      const decks: Decks = Object.fromEntries(which.map((s, k) => [s, loaded[k]]))
      setFails(0)
      setDay(today())
      setScope(which)
      setItems(byBoth((s) => decks[s]?.items ?? []))
      open(decks, today())
    } catch {
      setFails((n) => n + 1)
      setPhase('hub')
    } finally {
      loading.current = false
    }
  }
  const find = (decks: Decks, c: CardState): Item[] => { const i = decks[c.set]?.byId.get(c.id); return i ? [i] : [] }
  const openLesson = (decks: Decks, which: SetId[], date: string, withNew: boolean) => {
    const met = metToday(getSave().cards, date, which).flatMap((c) => find(decks, c))
    const news = withNew ? newItems(decks, which, date) : []
    setLesson({ met, news })
    setPhase(news.length > 0 || met.length > 0 ? 'lesson' : 'done')
  }
  /** Начать: сначала повторения, потом урок с новыми. */
  const start = (repeat = false) => void load(sets, (decks, date) => {
    setDecks(decks)
    setOnlyRepeat(repeat)
    const q = reviewQueue(decks, sets, date)
    const c = dayCounts(getSave().cards, getSave().piggy, date, unseenOf(getSave().cards))
    if (c.reviews + c.news > 0) track(queueStart(c.later))
    setBefore(doneToday(getSave().piggy, date).revDone)
    setQueue(q)
    if (q.length > 0) setPhase('play')
    else openLesson(decks, sets, date, true)
  })
  const check = (which: SetId[]) => void load(which, (decks, date) => { setOnlyRepeat(false); openLesson(decks, which, date, false) })
  const practice = (cards: CardState[], sameWay: boolean) => {
    const which = SET_IDS.filter((s) => cards.some((c) => c.set === s))
    void load(which, (decks) => {
      setList(cards.flatMap((c) => find(decks, c).map((item) => ({ item, dir: sameWay ? directionOf(0) : dirOf(c) }))))
      setPhase('practice')
    })
  }

  if (at === 'play') {
    return <Play queue={queue} day={day} before={before} onExit={hub} onDone={() => { if (onlyRepeat) setPhase('done'); else if (counts.news > 0 || unasked(metToday(save.cards, date, sets).map((c) => c.id), l).length > 0) openLesson(decks, sets, date, true); else setPhase('done') }} />
  }
  if (at === 'lesson') return <Lesson day={day} met={lesson.met} news={lesson.news} items={items} onExit={hub} onDone={() => setPhase('done')} />
  if (at === 'practice') return <Practice day={day} list={list} items={items} onExit={hub} />

  if (at === 'done') {
    const which = scope.length > 0 ? scope : sets
    const metCards = metToday(save.cards, date, which)
    const met = metCards.map((c) => c.id)
    const t = tally(met, l)
    const hard = hardLeft(met, l)
    const share = d.revDone + t.asked ? (d.revOk + t.self + t.pick) / (d.revDone + t.asked) : 1
    const tomorrow = tomorrowCount(save.cards, sets, date)
    const crowded = dueCards(save.cards, sets, date).length > 0 // часть повторений уже не поместилась в сегодня
    const met2 = SET_IDS.filter((s) => metCards.some((c) => c.set === s))
    const name = (id: string) => items[id.startsWith('w:') ? 'words' : 'countries'].find((i) => i.id === id)
    /** Не вспомнил или угадал сегодня — за весь день, а не только за этот заход. */
    const tough = [...save.cards.filter((c) => c.last === date && c.again && which.includes(c.set)).map((c) => c.id), ...hard].flatMap((id) => name(id) ?? [])
    const title = !onlyRepeat && t.met > 0 ? 'Итог урока' : total > 0 ? 'Повторения закончены' : 'Готово на сегодня'
    const parts = [t.self > 0 ? `Без подсказки ${t.self} из ${t.asked}` : '', t.pick > 0 ? `${t.self > 0 ? 'с подсказкой ещё' : 'С подсказкой'} ${t.pick}${t.self > 0 ? '' : ` из ${t.asked}`}` : ''].filter(Boolean).join(', ')
    const lessonText = t.asked < t.met ? `Проверено ${t.asked} из ${t.met}.${parts ? ` ${parts}.` : ''}`
      : t.self === t.met ? t.met === 1 ? 'Получилось с первого раза.' : `Все ${t.met} с первого раза.`
      : parts ? `${parts}.${t.hard > 0 ? ` Пока не получилось: ${t.hard}.` : ''}` : 'Давай попробуем ещё раз.'
    return (
      <main className="screen piggy" data-testid="piggy-done">
        <Head label="Копилка" onBack={hub} />
        <section className="result-card scene-card">
          <Mascot pose={share >= GOOD_SHARE ? 'wink' : 'oops'} size={112} className="mascot-result" />
          <h2>{title}</h2>
          {d.revDone > 0 && <p className="vs" data-testid="piggy-summary">Повторений: {d.revDone}, получилось {d.revOk}</p>}
          {!onlyRepeat && t.met > 0 && (
            <>
              <p className="vs" data-testid="piggy-lesson-sum">Новых карточек: {t.met}. {lessonText}</p>
              {t.again > 0 && <p className="hint small" data-testid="piggy-second">Со второй попытки получилось ещё {t.again}.</p>}
            </>
          )}
          <p className="when" data-testid="piggy-tomorrow">{met2.length > 0 ? `${crowded ? 'С завтрашнего дня в повторении: попробуй' : 'Завтра попробуй'} назвать ${met2.map((s) => TOMORROW[s]).join(' и ')}.` : tomorrow > 0 ? `Завтра ${plural(tomorrow, 'вернётся', 'вернутся', 'вернутся')}: ${tomorrow} ${cardsWord(tomorrow)}` : next ? `Завтра повторять нечего. Дальше — ${longDate(next).replace(/,.*/, '')}` : 'Завтра повторять нечего, придут новые'}</p>
          {counts.later > 0 && <p className="hint small" data-testid="piggy-later">Ещё {counts.later} оставим до завтра.</p>}
        </section>
        {tough.length > 0 && (
          <section className="chart-card" data-testid="piggy-hard">
            <h3>Трудные сегодня</h3>
            <ul className="chips">{tough.slice(0, 6).map((it) => <li key={it.id}><b>{pairOf(it)}</b></li>)}{tough.length > 6 && <li>Ещё {tough.length - 6}</li>}</ul>
          </section>
        )}
        {onlyRepeat && counts.news > 0 ? (
          <button className="btn" data-testid="piggy-see-new" onClick={() => start()}>Посмотреть {counts.news} {plural(counts.news, 'новую', 'новые', 'новых')}</button>
        ) : t.asked < t.met ? (
          <button className="btn" data-testid="piggy-check" onClick={() => check(which)}>Продолжить проверку</button>
        ) : hard.length > 0 ? (
          <button className="btn" data-testid="piggy-retry" onClick={() => practice(metCards.filter((c) => hard.includes(c.id)), true)}>Повторить трудные</button>
        ) : t.met > 0 && !onlyRepeat ? (
          <button className="btn" data-testid="piggy-repeat-all" onClick={() => practice(metCards, true)}>Ещё раз без подсказок</button>
        ) : null}
        <button className="btn secondary" data-testid="piggy-home" onClick={onExit}>На главную</button>
      </main>
    )
  }

  const busy = at === 'loading'
  const first = save.cards.length === 0
  const metCards = metToday(save.cards, date, sets)
  const met = metCards.map((c) => c.id)
  const ask = unasked(met, l).length
  const begun = met.some((id) => l.first[id]) || (l.open !== undefined && met.includes(l.open.id))
  const hard = hardLeft(met, l).length
  const known = knownFor(save.cards, sets, date)
  const seen = metCount(save.cards, date)
  const plan = newSets(sets, seen, unseenOf(save.cards), counts.news)
  const planText = SET_IDS.filter((s) => plan.includes(s)).map((s) => setWord(s, plan.filter((x) => x === s).length)).join(' и ')
  /** Все новые на сегодня ушли другому набору. */
  const other = sets.length > 0 && counts.news === 0 && met.length === 0 && d.newDone > 0 ? SET_IDS.find((s) => !sets.includes(s) && seen[s] > 0) : undefined
  const dayText = [
    counts.reviews > 0 && counts.news > 0 ? `Сначала повторим ${counts.reviews}, потом посмотрим новые: ${planText}.`
      : counts.reviews > 0 ? `Повторений: ${counts.reviews}.${counts.newMax === 0 ? ' Новых сегодня нет: сначала старые.' : ''}`
      : counts.news === 1 ? `${planText}. Сначала посмотри, потом попробуй ответить без подсказки.`
      : counts.news > 1 ? `${planText}. Сначала покажу пару карточек, потом спрошу тебя.`
      : next ? `Ближайшее повторение: ${longDate(next).replace(/,.*/, '')}.` : '',
    counts.later > 0 ? `Ещё ${counts.later} оставим до завтра.` : '',
  ].filter(Boolean).join(' ')
  const checkText = begun ? `Продолжить проверку · осталось ${ask}` : `Проверить себя · ${ask}`
  const main: { text: string; act: (() => void) | null; id: string } = sets.length === 0 ? { text: 'Сначала выбери набор', act: null, id: 'none' }
    : total > 0 ? { text: counts.news === 0 ? 'Начать повторение' : met.length > 0 && counts.reviews === 0 ? 'Продолжить урок' : 'Начать урок', act: () => start(), id: 'start' }
    : ask > 0 ? { text: checkText, act: () => check(sets), id: 'check' }
    : hard > 0 ? { text: `Повторить трудные · ${hard}`, act: () => practice(metCards.filter((c) => isHard(l.first[c.id]) && l.again[c.id] !== true), true), id: 'hard' }
    : met.length > 0 ? { text: 'Проверить себя ещё раз', act: () => practice(metCards, true), id: 'again' }
    : known.length > 0 ? { text: 'Потренироваться без зачёта', act: () => practice(known, false), id: 'practice' }
    : { text: 'На сегодня всё', act: null, id: 'none' }
  const recalled = recalledCount(save.cards)
  // Знакомый игрок приходит повторять: день и кнопка — первыми, выбор наборов ниже. Новичок сначала выбирает набор.
  const daily = (
    <>
      {newDay && <p className="notice" role="status" data-testid="piggy-newday">Начался новый день. Карточки обновились.</p>}
      {sets.length === 0 ? (
        <div className="today-box"><p className="when">Сегодня пока пусто</p><p className="hint small">Выбери набор, и здесь появятся карточки на сегодня.</p></div>
      ) : (
        <div className={first ? 'today-box' : 'today-box scene-card'} data-testid="piggy-counts">
          <p className="when" data-testid="piggy-today">{total > 0 ? `Сегодня ждёт: ${total} ${cardsWord(total)}` : 'На сегодня всё'}</p>
          <p className="hint small">{dayText}</p>
          {recalled > 0 && <p className="hint small" data-testid="piggy-recalled">Без подсказки после перерыва: {recalled}</p>}
        </div>
      )}
      {other && <p className="notice" data-testid="piggy-other">Все новые карточки на сегодня были {other === 'words' ? 'со словами. Страны' : 'со странами. Слова'} начнутся завтра, если останется место после повторений.</p>}
      {!first && sets.length > 0 && <p className="sets-now" data-testid="piggy-sets-now"><span>Сегодня · {SET_IDS.filter((x) => sets.includes(x)).map((x) => SET_TITLE[x]).join(' и ')}</span><button className="link" onClick={() => what.current?.scrollIntoView({ block: 'start' })}>Изменить</button></p>}
      {fails === 1 && !busy && <p className="notice" role="alert">Не получилось загрузить карточки. Проверь связь и нажми кнопку ещё раз.</p>}
      {fails > 1 && !busy ? (
        <div className="load-failed" role="alert" data-testid="piggy-failed">
          <p>Не удалось загрузить набор. Проверь связь и открой игру заново.</p>
          <button className="btn" onClick={() => globalThis.location.reload()}>Открыть игру заново</button>
          <button className="btn secondary" onClick={onExit}>К игре</button>
        </div>
      ) : (
        // oxlint-disable-next-line react/refs -- main.act срабатывает только по нажатию
        <button className="btn" data-testid="piggy-start" data-act={main.id} disabled={!main.act || busy} onClick={() => main.act?.()}>{busy ? 'Загружаю карточки…' : main.text}</button>
      )}
      {!busy && fails < 2 && total > 0 && ask > 0 && <button className="btn secondary" data-testid="piggy-check" onClick={() => check(sets)}>{checkText}</button>}
      {!busy && fails < 2 && counts.reviews > 0 && counts.news > 0 && <button className="btn secondary" data-testid="piggy-repeat" onClick={() => start(true)}>Только повторение</button>}
      {!busy && fails < 2 && other && <button className="btn secondary" data-testid="piggy-check-other" onClick={() => { const c = metToday(save.cards, date, [other]); if (unasked(c.map((x) => x.id), l).length > 0) check([other]); else practice(c, true) }}>Проверить сегодняшние {other === 'words' ? 'слова' : 'страны'}</button>}
    </>
  )
  return (
    <main key="hub" className="screen piggy" data-testid="piggy-hub">
      <Head label="Копилка" onBack={onExit} />
      {first ? <Scene pose="cards" title="Вспоминай без подсказки"><p>Посмотришь две карточки и сразу попробуешь вспомнить. Потом они вернутся через 1, 3, 7, 14 и 30 дней.</p></Scene> : !pickFirst && <div className="piggy-day" ref={above}>{daily}</div>}

      <h3 className="sub" ref={what}>Что учить</h3>
      <p className="hint small">Выбери один набор или сразу оба. Нажмёшь ещё раз — уберёшь.</p>
      <ul className="sets" aria-label="Наборы">
        {SET_IDS.map((s) => {
          const n = recalledCount(save.cards, s)
          return (
            <li key={s}>
              <button className="set-btn" data-testid={`set-${s}`} aria-pressed={sets.includes(s)} onClick={(e) => toggle(s, e.currentTarget)}>
                <b>{SET_TITLE[s]}</b>
                <span className="hint small">{setWord(s, SET_SIZE[s])}: {SET_HINT[s]}</span>
                {n > 0 && <span className="hint small">Без подсказки после перерыва: {n}</span>}
              </button>
            </li>
          )
        })}
      </ul>

      {pickFirst && daily}
    </main>
  )
}
