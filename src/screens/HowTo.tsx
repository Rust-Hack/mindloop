import { useState, type ReactNode } from 'react'
import { STOP_PAIRS, genRule, stopPrompt } from '../lib/probe'
import { useBack } from '../ui/back'
import { Glyph } from '../ui/Glyph'
import { Ring, Sign } from './BlinkTask'
import { BlinkTry } from './BlinkTry'
import { FindTry } from './FindTry'

export interface HowToInfo { title: string; line: string; example: ReactNode }

const cell = (child?: ReactNode) => <div className="ex-cell">{child}</div>

export const HOWTO: Record<string, HowToInfo> = {
  find: {
    title: 'Найди на месте',
    line: 'Запомни, где какой значок стоит. Потом они исчезнут: нажми на место нужного.',
    example: (
      <div className="ex-two" role="img" aria-label="Пример: сначала видно, где стоят синий круг и оранжевая звезда; потом поле пустое, и надо нажать туда, где была звезда">
        <figure><div className="ex-grid">{cell()}{cell(<Glyph id="circle-blue" size={30} />)}{cell()}{cell()}{cell()}{cell(<Glyph id="star-orange" size={30} />)}</div><figcaption>Запомни</figcaption></figure>
        <figure><div className="ex-grid">{cell()}{cell()}{cell()}{cell()}{cell()}<div className="ex-cell target">?</div></div><figcaption>Где была <Glyph id="star-orange" size={22} /></figcaption></figure>
      </div>
    ),
  },
  blink: {
    title: 'Где мигнуло',
    line: 'Смотри в центр. На миг появятся знак и кольца вокруг. Потом ответь на два вопроса: какой был знак и где стояло кольцо с прорезью сверху.',
    example: (
      <div className="ex-blink" role="img" aria-label="Пример: в центре плюс, слева кольцо с прорезью сверху — его и ищем, справа прорезь сбоку">
        <span className="hit"><Ring gap={0} size={44} /></span><Sign id="plus" size={44} /><Ring gap={1} size={44} />
      </div>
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
  back: {
    title: 'Числа назад',
    line: 'Цифры появляются по одной. Потом нажми их в обратном порядке: сначала последнюю. Ряд растёт, пока не ошибёшься дважды.',
    example: <div className="ex-sum">3 · 7 · 1 → <b>1 · 7 · 3</b></div>,
  },
  capsule: {
    title: 'Капсула на завтра',
    line: 'Три слова, у каждого свой значок. Сегодня придумай к ним картинку в голове, а завтра собери значки по памяти. Время не идёт.',
    example: (
      <div className="ex-pair"><b>маяк</b><span>—</span><Glyph id="star-blue" size={44} /></div>
    ),
  },
  yesterday: {
    title: 'Вчерашнее',
    line: 'Запомни пары слово и значок. Завтра я спрошу про них без подсказки.',
    example: (
      <div className="ex-pair"><b>мост</b><span>—</span><Glyph id="square-green" size={36} /></div>
    ),
  },
}

/** Задания замера: пример рисуем из фигур этого замера (они меняются от раза к разу). */
function probeInfo(keyName: string, index: number): HowToInfo | undefined {
  if (keyName === 'stop') {
    const p = STOP_PAIRS[index % STOP_PAIRS.length] as { go: string; stop: string }
    return {
      title: 'Стоп-сигнал',
      line: `Появляются значки по одному. ${stopPrompt(p)}.`,
      example: <div className="ex-pair"><Glyph id={p.go} size={44} /><span>жми</span><Glyph id={p.stop} size={44} /><span>нет</span></div>,
    }
  }
  if (keyName === 'rulefind') {
    return {
      title: 'Найди по правилу',
      line: 'Среди значков найди все нужные и отметь их. Потом нажми «Готово». Лишние отметки считаются ошибкой.',
      example: <div className="ex-pair"><Glyph id={genRule(index, 0).target} size={44} /><span>искать все такие</span></div>,
    }
  }
  return undefined
}

export function HowTo({ keyName, onOk, onBack, probe = 0 }: { /** Системная «Назад» в Telegram. */ onBack: () => void; keyName: string; onOk: () => void; probe?: number }) {
  const [trying, setTrying] = useState(false)
  useBack(trying ? () => setTrying(false) : onBack)
  const h = probeInfo(keyName, probe) ?? HOWTO[keyName]
  if (!h) return null
  if (trying) return keyName === 'blink' ? <BlinkTry onOk={onOk} /> : <FindTry onOk={onOk} />
  return (
    <main className="screen howto" data-testid="howto">
      <p className="eyebrow">Как играть</p>
      <h2>{h.title}</h2>
      <div className="example">{h.example}</div>
      <p className="lead small">{h.line}</p>
      <div className="foot">
      <button className="btn" onClick={onOk}>Понятно</button>
      {(keyName === 'find' || keyName === 'blink') && <button className="btn secondary" onClick={() => setTrying(true)}>Сначала попробовать</button>}
      </div>
    </main>
  )
}
