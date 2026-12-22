// Наборы «Копилки» в виде карточек. Сами данные (src/data/*) грузятся лениво отдельными кусками сборки:
// главный экран и вызов дня их не тянут, пока игрок не нажмёт «Начать» в Копилке.
import { NEAR, cardId, likeness, makeChoice, mixedKey, setOfId, type ChoiceQuestion, type Dir, type SetId } from './piggy'

export interface Item {
  id: string
  set: SetId
  /** Сторона A: английское слово или страна. Сторона B: перевод или столица. */
  a: string
  b: string
  /** Часть речи (у слов) — для подсказки. */
  pos?: string
  /** Для подбора похожих неверных вариантов: у слов — часть речи (служебные слова считаем наречиями), у стран — часть света. */
  group?: string
  /** Английский пример (у слов). */
  example?: string
  /** Перевод примера. */
  exampleRu?: string
  /** Без фразы слово понимается по-разному: пример показываем до ответа. */
  ctx?: true
  /** Подпись части речи, если общей не хватает. */
  label?: string
  /** Близкое по смыслу слово: в чужие варианты не берём. */
  twins?: string[]
  /** Уточнённый вопрос в обе стороны (страны, где «столица» — не один понятный ответ). */
  ask?: { fwd: string; rev: string }
  /** Код страны для флага. */
  iso?: string
  /** Пояснение к столице (у стран). */
  note?: string
}

export interface Deck { items: Item[]; byId: Map<string, Item>; order: string[] }

const cache = new Map<SetId, Promise<Deck>>()

function build(set: SetId, items: Item[]): Deck {
  // Слова — в перемешанном постоянном порядке (разные части речи вперемешку); страны — как в файле (сначала известные).
  const order = items.map((i) => i.id)
  if (set === 'words') order.sort((x, y) => mixedKey(x) - mixedKey(y))
  return { items, byId: new Map(items.map((i) => [i.id, i])), order }
}

/** Набор скачивается один раз. Помним загруженное и то, что качается сейчас; сорвавшуюся попытку забываем — следующая начнётся заново. */
export function loadDeck(set: SetId): Promise<Deck> {
  let p = cache.get(set)
  if (!p) {
    const mine = p = set === 'words'
      ? import('../data/words-en').then((m) => build(set, m.WORDS_EN.map(([en, ru, pos, ex, exRu]) => {
        const twins = m.TWINS.filter((t) => t.includes(en)).flat().filter((x) => x !== en).map((x) => cardId(set, x))
        return { id: cardId(set, en), set, a: en, b: ru, pos, group: pos === 'other' ? 'adv' : pos, example: ex, exampleRu: exRu, ...(m.IN_CONTEXT.has(en) ? { ctx: true as const } : {}), ...(m.POS_OF[en] ? { label: m.POS_OF[en] } : {}), ...(twins.length ? { twins } : {}) }
      })))
      : import('../data/countries').then((m) => build(set, m.COUNTRIES.map(([iso, name, capital, note]) => ({ id: cardId(set, iso), set, a: name, b: capital, iso, group: m.REGION_OF[iso] ?? 'eu', ...(note ? { note } : {}), ...(m.CAPITAL_ASK[iso] ? { ask: m.CAPITAL_ASK[iso] } : {}) }))))
    cache.set(set, mine)
    mine.catch(() => { if (cache.get(set) === mine) cache.delete(set) })
  }
  return p
}

/** Чужие карточки, из которых берём неверные варианты: без близких по смыслу. */
export const rivals = (it: Item, items: Item[]): Item[] => items.filter((o) => o.id !== it.id && !it.twins?.includes(o.id))
/** Четыре варианта для вопроса или null, если честного выбора не получается. */
export function choiceFor(it: Item, dir: Dir, items: Item[], seed: string): ChoiceQuestion | null {
  if (!choiceAllowed(it, dir, items)) return null
  return makeChoice(backOf(it, dir), rivals(it, items).map((o) => ({ text: backOf(o, dir), ...(o.group ? { group: o.group } : {}) })), it.group, seed)
}

/** Можно ли спрашивать эту карточку выбором из 4. Нельзя, когда ответ выдаёт сам вопрос: столица называется так же, как страна («Монако → Монако»,
 *  «Эль-Кувейт» в «Кувейте»), или спрашиваем роль города. Такие карточки — только самооценкой. */
export function choiceAllowed(it: Item, dir: Dir, items: Item[]): boolean {
  if (it.set === 'countries') {
    if (it.ask) return false // вопрос про роль города: чужая столица рядом только запутает
    const a = it.a.toLowerCase(), b = it.b.toLowerCase()
    if (a === b || a.includes(b) || b.includes(a)) return false
  }
  // Нужно хотя бы три «достаточно похожих» чужих варианта; у ответа с редкой длиной или формой («до тех пор, пока не») их нет — только самооценка.
  const ans = backOf(it, dir)
  const near = new Set(rivals(it, items).filter((o) => backOf(o, dir) !== ans && likeness(ans, it.group, { text: backOf(o, dir), ...(o.group ? { group: o.group } : {}) }) <= NEAR).map((o) => backOf(o, dir)))
  return near.size >= 3
}

export const POS_LABEL: Record<string, string> = { n: 'существительное', v: 'глагол', adj: 'прилагательное', adv: 'наречие' }

/** Что спрашиваем и что отвечаем в данном направлении. */
export const frontOf = (it: Item, dir: Dir): string => (dir === 'fwd' ? it.a : it.b)
export const backOf = (it: Item, dir: Dir): string => (dir === 'fwd' ? it.b : it.a)

/** Вопрос словами. Само слово, страна или столица — крупно под ним. */
export function promptOf(it: Item, dir: Dir): string {
  if (it.ask) return it.ask[dir]
  if (it.set === 'countries') return dir === 'fwd' ? 'Назови столицу' : 'Столица какой страны?'
  if (dir === 'fwd') return it.ctx ? 'Что значит это слово здесь?' : 'Что значит это слово?'
  return it.ctx ? 'Какое слово пропущено?' : 'Как это по-английски?'
}
/** Пример с пропуском вместо слова: «The tea is ___ hot.» */
export const gapped = (it: Item): string => (it.example ?? '').replace(new RegExp(`\\b${it.a}\\w*`, 'gi'), '___')
/** Ответ одной строкой: «Россия — Москва». */
export const pairOf = (it: Item): string => `${it.a} — ${it.b}`
/** Чем был чужой вариант: «Вашингтон — столица: США», «овощ — это vegetable». Выбирают всегда текст обратной стороны. */
export function mixUp(picked: string, dir: Dir, items: Item[]): string {
  const o = items.find((x) => backOf(x, dir) === picked)
  if (!o) return ''
  if (o.set === 'words') return `«${picked}» — это ${frontOf(o, dir)}.`
  return `${pairOf(o)}.`
}

/** Эмодзи-флаг из кода страны: два «региональных индикатора». */
export const flagEmoji = (iso: string): string => [...iso.toUpperCase()].map((ch) => String.fromCodePoint(0x1f1e6 + ch.charCodeAt(0) - 65)).join('')

let flags: boolean | null = null
/** Умеет ли система рисовать эмодзи-флаги (на Windows их нет: вместо флага видны две буквы). Рисуем флаг Франции на канве
 *  и ищем цветные пиксели; буквы чёрно-белые. Нет канвы — считаем, что флагов нет. Флаг — дополнение, карточка работает и без него. */
export function flagsWork(): boolean {
  if (flags !== null) return flags
  flags = false
  try {
    const c = document.createElement('canvas')
    c.width = 40; c.height = 40
    const ctx = c.getContext('2d', { willReadFrequently: true })
    if (!ctx) return flags
    ctx.font = '32px sans-serif'
    ctx.textBaseline = 'top'
    ctx.fillText(flagEmoji('FR'), 0, 0)
    const px = ctx.getImageData(0, 0, 40, 40).data
    for (let i = 0; i < px.length; i += 4) {
      if ((px[i + 3] as number) > 200 && Math.max(px[i] as number, px[i + 1] as number, px[i + 2] as number) - Math.min(px[i] as number, px[i + 1] as number, px[i + 2] as number) > 80) { flags = true; break }
    }
  } catch {
    flags = false
  }
  return flags
}

export { setOfId }
