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
    line: 'Запомни, где стоит каждый значок. Потом они исчезнут. Я покажу один, а ты нажмёшь на клетку, где он был.',
    example: (
      <div className="ex-two" role="img" aria-label="Пример: сначала видно, где стоят синий круг и оранжевая звезда; потом поле пустое, и надо нажать туда, где была звезда">
        <figure><div className="ex-grid">{cell()}{cell(<Glyph id="circle-blue" size={30} />)}{cell()}{cell()}{cell()}{cell(<Glyph id="star-orange" size={30} />)}</div><figcaption>Запомни</figcaption></figure>
        <figure><div className="ex-grid">{cell()}{cell()}{cell()}{cell()}{cell()}<div className="ex-cell target">?</div></div><figcaption>Где была <Glyph id="star-orange" size={22} /></figcaption></figure>
      </div>
    ),
  },
  blink: {
    title: 'Где мигнуло',
    line: 'Смотри в центр. На миг появится знак, а вокруг кольца.\nЗапомни две вещи: какой был знак, плюс или крест, и где стояло кольцо с прорезью сверху. В примере оно выделено.',
    example: (
      <div className="ex-blink" role="img" aria-label="Пример: в центре плюс, слева кольцо с прорезью сверху — его и ищем, справа прорезь сбоку">
        <span className="hit"><Ring gap={0} size={44} /></span><Sign id="plus" size={44} /><Ring gap={1} size={44} />
      </div>
    ),
  },
  count: {
    title: 'Счёт на лету',
    line: 'Посчитай в уме и нажми верный ответ, пока полоска наверху не закончилась.',
    example: <div className="ex-sum">7 + 5 − 3 = <b>9</b></div>,
  },
  shift: {
    title: 'Смена правил',
    line: 'Посмотри на фигуру в центре. Сверху написано, что искать внизу: такой же цвет или такую же форму. Это будет меняться, поглядывай наверх.',
    example: (
      <div className="ex-shift" role="img" aria-label="Пример: в центре красный круг; такой же цвет у красного квадрата, такая же форма у синего круга">
        <Glyph id="circle-red" size={56} />
        <div className="ex-rules"><span>такой же цвет</span><Glyph id="square-red" size={36} /><span>такая же форма</span><Glyph id="circle-blue" size={36} /></div>
      </div>
    ),
  },
  next: {
    title: 'Что дальше',
    line: 'Ряд меняется по одному правилу. Догадайся по какому и выбери снизу, что встанет вместо вопроса. Время не идёт.',
    example: <div className="ex-sum">2, 4, 6, 8, <b>?</b></div>,
  },
  order: {
    title: 'Повтори порядок',
    line: 'Клетки загораются по одной. Запомни, какая за какой, и нажми их в том же порядке. Если написано «в обратном», начни с последней.',
    example: (
      <div className="ex-grid" aria-label="Пример: клетки загораются по одной">
        {cell()}{cell(<span className="ex-lit" />)}{cell()}{cell(<span className="ex-lit dim" />)}{cell()}{cell()}{cell()}{cell()}{cell()}
      </div>
    ),
  },
  palace: {
    title: 'Дворец',
    line: 'Идёшь по дому: дверь, прихожая, кухня… В каждом месте лежит предмет, представь его там. Потом минута примеров, и я спрошу, что где было.',
    example: <div className="ex-pair"><b>кухня</b><span>—</span><b>зонт</b></div>,
  },
  back: {
    title: 'Числа назад',
    line: 'Цифры появляются по одной, пока только смотри. Потом нажми их с конца: сначала последнюю. Ряд растёт, пока не ошибёшься дважды.',
    example: <div className="ex-sum">3 · 7 · 1 → <b>1 · 7 · 3</b></div>,
  },
  capsule: {
    title: 'Капсула на завтра',
    line: 'Запомни три пары: слово и значок. Придумай сценку, которая их связывает. Завтра попробуешь собрать значки по памяти. Время не идёт.',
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
      line: `Значки появляются по одному. ${stopPrompt(p)}: ничего не нажимай, он исчезнет сам.`,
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
