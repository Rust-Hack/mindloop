// Что будет после подбора: план занятия и слова перед стартом — из одного решения. План Mindloop 1.3, раздел 1.
import type { FitResult } from './fit'
import { FAMILY, TITLE, WITH } from './tasks'
import type { TrainingData } from './trainTypes'

/** Уровень, который игрок взял. */
export type Taken = FitResult['base'] & { q: number }
export interface FitNext {
  /** С этого задания начнём. */
  first: string
  /** Второе, если оно уже известно; null — выберем из другой группы. */
  second: string | null
  /** Пропущенные и прерванные: сами в план не возвращаются. */
  avoid: string[]
  /** Оба взятых из одной группы — игрок выбирает, с чего начать. */
  choice: [string, string] | null
}

/** `tasks` — что выбрали для подбора, по порядку; `lead` — с чего игрок решил начать. Ничего не взял — null, занятие не собираем. */
export function fitNext(tasks: string[], results: FitResult[], taken: string[], lead?: string | null): FitNext | null {
  const [a, b] = tasks.filter((x) => taken.includes(x))
  if (!a) return null
  const done = results.filter((r) => r.q !== null).map((r) => r.base.id)
  const avoid = tasks.filter((x) => !done.includes(x))
  if (b) {
    if (FAMILY[a] !== FAMILY[b]) return { first: a, second: b, avoid, choice: null }
    return { first: lead === b ? b : a, second: null, avoid, choice: [a, b] }
  }
  const kept = tasks.find((x) => x !== a && done.includes(x) && FAMILY[x] !== FAMILY[a])
  return { first: a, second: kept ?? null, avoid, choice: null }
}

const waits = (t: TrainingData, id: string): boolean => (t.acc[id]?.t ?? 0) > 0
const WAIT = 'Сначала закончим начатый уровень. Пробу начнём со следующего блока.'
const tryText = (x: Taken): string => `Пробуем уровень ${x.q}. ${x.fresh ? `Обычный старт — ${x.s}.` : `Твой уровень ${x.s} сохранён.`}`
const named = (id: string): string => `«${TITLE[id]}»`

/** Слова перед кнопкой. `plan` — задания готового плана, если пришли из него. */
export function fitWords(t: TrainingData, next: FitNext, taken: Taken[], plan: string[] | null): string {
  const of = (id: string) => taken.find((x) => x.id === id)
  if (plan) {
    return taken.map((x) => (!plan.includes(x.id) ? `Уровень ${x.q} сохраним до следующего занятия ${WITH[x.id]}.`
      : `${named(x.id)}. ${waits(t, x.id) ? WAIT : tryText(x)}`)).join(' ')
  }
  const first = of(next.first) as Taken
  const second = next.second ? of(next.second) : undefined
  const late = taken.filter((x) => waits(t, x.id) && (x === first || x === second))
  if (second) {
    const tail = late.length > 0 ? late.map((x) => `${named(x.id)}: ${WAIT.charAt(0).toLowerCase()}${WAIT.slice(1)}`).join(' ') : first.fresh || second.fresh ? '' : 'Твои уровни сохранены.'
    return `Сначала — ${named(first.id)}, затем — ${named(second.id)}. ${tail}`.trim()
  }
  const head = `Сначала — ${named(first.id)}. ${late.length > 0 ? WAIT : tryText(first)}`
  if (next.choice) return `${head} Второй уровень сохраним до следующей встречи с заданием.`
  return next.second ? `${head} Затем — ${named(next.second)}.` : head
}
