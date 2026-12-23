// Одна сводка за неделю для «Моего пути»: что было на самом деле, без оценок и без штрафа за пропуск.
import type { CapsuleDone } from './capsule'
import { addDays, plural } from './dates'
import type { Miss } from './misses'
import type { DayRecord } from './score'

export interface Week { played: number; lines: string[]; /** Ошибка «время вышло», с которой можно потренироваться без таймера. */ late: Miss | null }

export function weekSummary(days: Record<string, DayRecord>, capsules: CapsuleDone[], misses: Miss[], today: string): Week {
  const since = addDays(today, -6)
  const inWeek = (d: string) => d >= since && d <= today
  const played = Object.keys(days).filter(inWeek).length
  const lines = [played === 0 ? 'На этой неделе вызовов ещё не было.' : `Вызов сыгран ${played} ${plural(played, 'день', 'дня', 'дней')} из 7.`]
  const caps = capsules.filter((c) => inWeek(c.openedOn))
  const size = caps.reduce((s, c) => s + c.size, 0)
  if (size > 0) {
    const built = caps.reduce((s, c) => s + c.built, 0)
    const hinted = caps.reduce((s, c) => s + c.hinted, 0)
    lines.push(`Из ${size} ${plural(size, 'пары', 'пар', 'пар')} собрал ${built}${hinted ? `, ещё ${hinted} узнал с подсказкой` : ''}.`)
  }
  const late = misses.filter((m) => inWeek(m.date) && m.late && m.count)
  // считаем по сохранённым примерам, а их не больше сорока: точного числа за неделю здесь нет
  if (late.length > 0) lines.push(`В сохранённых примерах на счёте время вышло ${late.length} ${plural(late.length, 'раз', 'раза', 'раз')}.`)
  return { played, lines, late: late[late.length - 1] ?? null }
}
