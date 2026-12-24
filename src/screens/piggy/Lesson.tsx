import { useRef, useState } from 'react'
import { choiceFor, type Item } from '../../lib/deck'
import { nextStep, toRetry, type First, type Step, type Where } from '../../lib/lesson'
import { getLesson, lessonAgain, lessonFirst, lessonOpen, meetPiggy, saveLost } from '../../state'
import { Bar } from '../../ui/Bar'
import { cardsWord } from '../cards-text'
import { Ask } from './Ask'
import { Extra, Face } from './Face'

const MEET: Record<Item['set'], (i: Item) => string> = {
  words: (i) => `Произнеси ${i.a} и попробуй запомнить, что это значит.`,
  countries: () => 'Скажи вслух или про себя, какой это город.',
}

type Pos = Omit<Where, 'lesson'>

/** Урок: две карточки → два вопроса → следующая пара → трудные ещё раз. Сроки карточек вопросы не меняют.
 *  `met` — с чем уже познакомился сегодня, `news` — что ещё покажем. */
export function Lesson({ day, met: met0, news: news0, items, onDone, onExit }: { day: string; met: Item[]; news: Item[]; items: Record<Item['set'], Item[]>; onDone: () => void; onExit: () => void }) {
  const all = new Map([...met0, ...news0].map((i) => [i.id, i]))
  const [cur, setCur] = useState<Pos & { n: number; step: Step }>(() => {
    const p: Pos = { met: met0.map((i) => i.id), news: news0.map((i) => i.id), last: null, rested: met0.length, warmed: false }
    return { ...p, n: 0, step: nextStep({ ...p, lesson: getLesson() }) }
  })
  /** Номер шага, который уже закрыт: повторное нажатие на той же карточке не перескакивает через следующую. */
  const closed = useRef(-1)
  const once = (f: () => void) => { if (closed.current === cur.n) return; closed.current = cur.n; f() }
  const { met, news, step: s } = cur
  const go = (over: Partial<Pos>) => {
    const p: Pos = { met, news, last: cur.last, rested: cur.rested, warmed: cur.warmed, ...over }
    const step = nextStep({ ...p, lesson: getLesson() })
    if (step.kind === 'sum') onDone()
    else setCur({ ...p, n: cur.n + 1, step })
  }
  const total = met.length + news.length
  const l = getLesson()
  const asked = met.filter((id) => l.first[id]).length

  const meet = (item: Item) => once(() => {
    meetPiggy(item.id, item.set, day)
    go({ met: [...met, item.id], news: news.slice(1), last: item.id })
  })
  const answered = (id: string, x: First, kind: Step['kind']) => once(() => {
    if (kind === 'ask') lessonFirst(id, x, day)
    if (kind === 'retry') lessonAgain(id, x === 'self', day)
    go({ last: id, warmed: cur.warmed || kind === 'warm' })
  })

  let body
  if (s.kind === 'intro') {
    const item = all.get(s.id) as Item
    const ask = nextStep({ ...cur, met: [...met, item.id], news: news.slice(1), lesson: l }).kind === 'ask'
    body = (
      <section className="pcard" data-testid="piggy-card" data-kind="intro" data-id={item.id}>
        <span className="eyebrow">Знакомство · {met.length + 1} из {total}</span>
        <Face item={item} dir="fwd" back={false} />
        <div className="pdivider" />
        <Face item={item} dir="fwd" back />
        <Extra item={item} />
        <p className="hint small">{MEET[item.set](item)}</p>
        <button className="btn pact" data-testid="piggy-memo" onClick={() => meet(item)}>{ask ? 'Проверить себя' : 'Дальше'}</button>
      </section>
    )
  } else if (s.kind === 'pause') {
    const self = met.filter((id) => l.first[id] === 'self').length
    const back = toRetry(met, l).length
    const n = Math.min(2, news.length)
    body = (
      <section className="pcard" data-testid="piggy-pause">
        <h2>{met.length} {cardsWord(met.length)} позади</h2>
        <p>Без подсказки {self} из {met.length}.{back === 1 ? ' К одному вопросу ещё вернёмся.' : back > 1 ? ` Вопросов, к которым вернёмся: ${back}.` : ''}</p>
        <button className="btn pact" data-testid="piggy-more" onClick={() => once(() => go({ rested: met.length }))}>Ещё {n} {cardsWord(n)}</button>
        <button className="btn secondary" data-testid="piggy-enough" onClick={() => once(onDone)}>Закончить на сегодня</button>
      </section>
    )
  } else if (s.kind !== 'sum') {
    const item = all.get(s.id) as Item
    const { kind, id } = s
    body = (
      <Ask
        key={cur.n} item={item} dir="fwd" items={items[item.set]}
        label={kind === 'ask' ? `Вопрос ${met.indexOf(id) + 1} из ${met.length}` : kind === 'retry' ? 'Ещё раз трудное' : 'Разминка, без счёта'}
        choice={kind === 'ask' ? choiceFor(item, 'fwd', items[item.set], `lesson:${id}:${day}`) : null}
        opened={kind === 'ask' && l.open?.id === id ? l.open.how : undefined}
        {...(kind === 'ask' ? { onOpen: (how) => lessonOpen(id, how, day), onMark: (x) => lessonFirst(id, x, day) } : {})}
        onDone={(x) => answered(id, x, kind)}
      />
    )
  }
  return (
    <main className="screen piggy-play" data-testid="piggy-lesson">
      <Bar label="Урок" steps={total} current={asked} onExit={onExit} what="урока" note="Карточки и ответы сохранены: продолжишь с этого места сегодня в любое время." />
      {saveLost() && <p className="notice" role="alert">Сейчас прогресс сохранится только до закрытия игры.</p>}
      {body}
    </main>
  )
}
