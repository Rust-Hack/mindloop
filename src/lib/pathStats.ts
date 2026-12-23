// «Стал лучше в игре» для тренировки: уровень и результат по заданиям из истории подходов. Без React.
import { BLINK_GEN } from './daily'
import { plural } from './dates'
import type { ProbeId, ProbeRecord, SetRecord } from './trainTypes'

export interface TrainStat {
  task: string
  /** Уровень, с которого считаем, и сейчас. После подбора считаем с принятого уровня: скачок до него — выбор, а не рост. */
  first: number
  now: number
  /** Доля верных (0..100) в последнее занятие по этому заданию и дата. */
  lastShare: number
  lastDate: string
  /** Сколько попыток сыграно всего. */
  total: number
  /** Старт по подбору. */
  fit: boolean
}

export function trainStats(blocks: SetRecord[], levels: Record<string, number>, order: string[]): TrainStat[] {
  return order.flatMap((task) => {
    // «Где мигнуло» по прежним правилам с новым не складываем
    const rows = blocks.filter((b) => b.task === task && (task !== 'blink' || b.gen === BLINK_GEN))
    const fit = rows.filter((b) => b.fit).pop()
    const first = fit ?? rows[0]
    if (!first) return []
    const lastDate = rows.reduce((m, r) => (r.date > m ? r.date : m), '')
    const lastRows = rows.filter((r) => r.date === lastDate)
    const c = lastRows.reduce((s, r) => s + r.correct, 0)
    const t = lastRows.reduce((s, r) => s + r.total, 0)
    return [{
      task, first: first.level, now: levels[task] ?? (rows[rows.length - 1] as SetRecord).level,
      lastShare: t ? Math.round((c / t) * 100) : 0, lastDate, total: rows.reduce((s, r) => s + r.total, 0), fit: !!fit,
    }]
  })
}

export interface ProbePoint { date: string; value: number; text: string }
/** Точки замера по заданию: одно главное число на каждый замер (для «ты против себя»). */
export function probePoints(probes: ProbeRecord[], task: ProbeId): ProbePoint[] {
  const sorted = [...probes].sort((a, b) => (a.date < b.date ? -1 : 1))
  return sorted.flatMap((p) => {
    if (task === 'stop' && p.stop) return [{ date: p.date, value: p.stop.acc, text: `${p.stop.acc}%` }]
    if (task === 'rulefind' && p.rulefind) return [{ date: p.date, value: p.rulefind.acc, text: `${p.rulefind.acc}%` }]
    if (task === 'back' && p.back) return [{ date: p.date, value: p.back.span, text: `${p.back.span} ${plural(p.back.span, 'цифра', 'цифры', 'цифр')}` }]
    return []
  })
}
