// Наборы «Копилки» в виде карточек. Сами данные (src/data/*) грузятся лениво отдельными кусками сборки:
// главный экран и вызов дня их не тянут, пока игрок не нажмёт «Начать» в Копилке.
import { NEAR, cardId, likeness, mixedKey, setOfId, type Dir, type SetId } from './piggy'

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
      ? import('../data/words-en').then((m) => build(set, m.WORDS_EN.map(([en, ru, pos, ex]) => ({ id: cardId(set, en), set, a: en, b: ru, pos, group: pos === 'other' ? 'adv' : pos, example: ex }))))
      : import('../data/countries').then((m) => build(set, m.COUNTRIES.map(([iso, name, capital, note]) => ({ id: cardId(set, iso), set, a: name, b: capital, iso, group: m.REGION_OF[iso] ?? 'eu', ...(note ? { note } : {}) }))))
    cache.set(set, mine)
    mine.catch(() => { if (cache.get(set) === mine) cache.delete(set) })
  }
  return p
}

/** Можно ли спрашивать эту карточку выбором из 4. Нельзя, когда ответ выдаёт сам вопрос: столица называется так же, как страна («Монако → Монако»,
 *  «Эль-Кувейт» в «Кувейте»), или ответ — длинная составная строка с несколькими столицами (её видно по форме). Такие карточки — только самооценкой. */
export function choiceAllowed(it: Item, dir: Dir, items: Item[]): boolean {
  if (it.set === 'countries') {
    const a = it.a.toLowerCase(), b = it.b.toLowerCase()
    if (a === b || a.includes(b) || b.includes(a)) return false
    if (dir === 'fwd' && /, | и /.test(it.b)) return false
  }
  // Нужно хотя бы три «достаточно похожих» чужих варианта; у ответа с редкой длиной или формой («до тех пор, пока не») их нет — только самооценка.
  const ans = backOf(it, dir)
  const near = new Set(items.filter((o) => o.id !== it.id && backOf(o, dir) !== ans && likeness(ans, it.group, { text: backOf(o, dir), ...(o.group ? { group: o.group } : {}) }) <= NEAR).map((o) => backOf(o, dir)))
  return near.size >= 3
}

export const POS_LABEL: Record<string, string> = { n: 'существительное', v: 'глагол', adj: 'прилагательное', adv: 'наречие' }

/** Что спрашиваем и что отвечаем в данном направлении. */
export const frontOf = (it: Item, dir: Dir): string => (dir === 'fwd' ? it.a : it.b)
export const backOf = (it: Item, dir: Dir): string => (dir === 'fwd' ? it.b : it.a)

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
