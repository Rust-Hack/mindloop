import type { ReactNode } from 'react'
import { Glyph } from '../ui/Glyph'

export interface HowToInfo { title: string; line: string; example: ReactNode }

const cell = (child?: ReactNode) => <div className="ex-cell">{child}</div>

export const HOWTO: Record<string, HowToInfo> = {
  find: {
    title: 'Найди на месте',
    line: 'Запомни, где какой значок стоит, потом нажми на место нужного.',
    example: (
      <div className="ex-grid" aria-label="Пример: в одной клетке стоит синий круг">
        {cell()}{cell(<Glyph id="circle-blue" size={30} />)}{cell()}{cell()}{cell()}{cell(<Glyph id="star-orange" size={30} />)}
      </div>
    ),
  },
  blink: {
    title: 'Где мигнуло',
    line: 'Смотри на точку в центре. Когда у края мигнёт кружок, нажми на это место.',
    example: (
      <svg width="140" height="90" viewBox="0 0 140 90" role="img" aria-label="Пример: точка в центре и кружок у края">
        <circle cx="70" cy="45" r="4" fill="var(--text)" />
        <circle cx="16" cy="45" r="11" fill="var(--accent)" />
        <circle cx="124" cy="45" r="11" fill="none" stroke="var(--hint)" strokeWidth="2.5" />
      </svg>
    ),
  },
  count: {
    title: 'Счёт на лету',
    line: 'Посчитай в уме и нажми верный ответ. Времени немного.',
    example: <div className="ex-sum">7 + 5 = <b>12</b></div>,
  },
  shift: {
    title: 'Смена правил',
    line: 'Сверху написано правило: по цвету или по форме. Нажми образец, который подходит карточке по этому правилу. Правило будет меняться.',
    example: (
      <div className="ex-shift" aria-label="Пример: карточка — красный круг; по цвету подходит красный квадрат, по форме — синий круг">
        <Glyph id="circle-red" size={48} /><span>→</span><Glyph id="square-red" size={36} /><span className="hint">по цвету</span>
      </div>
    ),
  },
  next: {
    title: 'Что дальше',
    line: 'В ряду есть закономерность. Найди её и выбери, что идёт следом. Времени много, торопиться не надо.',
    example: <div className="ex-sum">2, 4, 6, 8, <b>?</b></div>,
  },
  order: {
    title: 'Повтори порядок',
    line: 'Клетки загораются по одной. Запомни порядок и нажми их так же. Иногда нужно нажимать с последней, это будет написано.',
    example: (
      <div className="ex-grid" aria-label="Пример: клетки загораются по одной">
        {cell()}{cell(<span className="ex-lit" />)}{cell()}{cell(<span className="ex-lit dim" />)}{cell()}{cell()}{cell()}{cell()}{cell()}
      </div>
    ),
  },
  palace: {
    title: 'Дворец',
    line: 'Пройди по знакомому маршруту: дверь, прихожая, кухня… В каждом месте представь предмет. Через минуту вспомни, что где лежало.',
    example: <div className="ex-pair"><b>кухня</b><span>—</span><b>зонт</b></div>,
  },
  stop: {
    title: 'Стоп-сигнал',
    line: 'Появляются значки по одному. Зелёный круг — нажми «Жми». Красный квадрат — не нажимай.',
    example: <div className="ex-pair"><Glyph id="circle-green" size={44} /><span>жми</span><Glyph id="square-red" size={44} /><span>нет</span></div>,
  },
  rulefind: {
    title: 'Найди по правилу',
    line: 'Среди значков найди все нужные и отметь их. Потом нажми «Готово». Лишние отметки считаются ошибкой.',
    example: <div className="ex-pair"><Glyph id="circle-red" size={44} /><span>искать все такие</span></div>,
  },
  back: {
    title: 'Числа назад',
    line: 'Цифры появляются по одной. Потом нажми их в обратном порядке: сначала последнюю. Ряд растёт, пока не ошибёшься дважды.',
    example: <div className="ex-sum">3 · 7 · 1 → <b>1 · 7 · 3</b></div>,
  },
  yesterday: {
    title: 'Вчерашнее',
    line: 'Запомни пары слово и значок. Завтра я спрошу про них без подсказки.',
    example: (
      <div className="ex-pair"><b>мост</b><span>—</span><Glyph id="square-green" size={36} /></div>
    ),
  },
}

export function HowTo({ keyName, onOk }: { keyName: string; onOk: () => void }) {
  const h = HOWTO[keyName]
  if (!h) return null
  return (
    <main className="screen howto" data-testid="howto">
      <p className="eyebrow">Как играть</p>
      <h2>{h.title}</h2>
      <div className="example">{h.example}</div>
      <p className="lead small">{h.line}</p>
      <button className="btn" onClick={onOk}>Понятно</button>
    </main>
  )
}
