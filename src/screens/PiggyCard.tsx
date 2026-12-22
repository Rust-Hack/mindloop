import { longDate, plural } from '../lib/dates'
import { metToday, unasked } from '../lib/lesson'
import { dayCounts, nextDueDate, recalledCount, unseenOf } from '../lib/piggy'
import { getLesson, getSave, today } from '../state'
import { cardsWord } from './cards-text'
import type { Route } from './Today'

/** Карточка «Копилка» на главном экране: сколько карточек ждёт сегодня или сколько вопросов осталось в уроке. Данные наборов не грузит. */
export function PiggyCard({ go }: { go: (r: Route) => void }) {
  const save = getSave()
  const date = today()
  const sets = save.piggy.sets
  const c = dayCounts(save.cards, save.piggy, date, unseenOf(save.cards))
  const total = c.reviews + c.news
  const next = nextDueDate(save.cards, sets, date)
  const recalled = recalledCount(save.cards)
  const met = metToday(save.cards, date, sets).map((x) => x.id)
  const l = getLesson()
  const left = unasked(met, l).length
  /** Начал проверку и вышел: это важнее числа карточек. */
  const begun = left > 0 && (left < met.length || l.open !== undefined)
  const line = sets.length === 0 ? 'Английские слова и столицы'
    : begun ? `Осталось ${left} ${plural(left, 'вопрос', 'вопроса', 'вопросов')}`
    : total > 0 ? `Ждёт ${total} ${cardsWord(total)}`
    : next ? `На сегодня всё. Дальше — ${longDate(next).replace(/,.*/, '')}` : 'На сегодня всё'
  return (
    <section className="train-card tile piggy-card" data-testid="piggy-card-home" aria-labelledby="piggy-title">
      <h2 id="piggy-title">Копилка</h2>
      <p className="when" data-testid="piggy-home-line">{line}</p>
      {recalled > 0 && <p className="hint small" data-testid="piggy-home-recalled">Вспомнил сам: {recalled}</p>}
      <button className="btn" data-testid="piggy-open" onClick={() => go('piggy')}>{sets.length === 0 ? 'Выбрать, что учить' : begun ? 'Продолжить' : total > 0 ? 'Учить' : 'Открыть'}</button>
    </section>
  )
}
