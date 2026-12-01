// Типы тренировки и контрольного замера (хранятся в mindloop.v1, схема 2).
export type TrainId = 'find' | 'blink' | 'shift' | 'count' | 'next' | 'order' | 'palace'
export type ProbeId = 'stop' | 'rulefind' | 'back'

/** Итог одного подхода (10 попыток; у «Дворца» и «Повтори порядок» подход меньше). */
export interface SetRecord { date: string; task: string; level: number; correct: number; total: number }
/** Итог блока тренировки: что играл и как сдвинулся уровень. */
export interface BlockLog { task: string; correct: number; total: number; from: number; to: number }

export interface StopResult { acc: number; rt: number; hits: number; misses: number; falseAlarms: number; total: number }
export interface RuleResult { acc: number; secs: number; hits: number; falsePicks: number; missed: number; targets: number; boards: number }
export interface BackResult { span: number; tries: number }
export interface ProbeRecord { date: string; index: number; stop?: StopResult; rulefind?: RuleResult; back?: BackResult }

/** «Дворец»: где остановились на маршруте. Время ожидания — абсолютное (когда кончится), поэтому выход его не сбрасывает. */
export interface PalaceSave { phase: 'show' | 'wait' | 'recall'; i: number; waitEnd: number; results: boolean[] }

/** Начатое занятие: тренировка (4 блока) или контрольный замер (3 задания). Пишется после каждого ответа. */
export interface TrainSession {
  kind: 'train' | 'probe'
  id: string
  startedOn: string
  seed: string
  plan: string[]
  /** Номер блока (у замера — номер задания). */
  block: number
  /** Номер подхода внутри блока. */
  set: number
  /** Ответов в текущем подходе и верных из них. */
  done: number
  correct: number
  /** Уровень задания в начале блока и итог блока по ответам (для строки «уровень 4 → 5»). */
  blockFrom: number
  blockCorrect: number
  blockTotal: number
  /** Итоги пройденных блоков. */
  log: BlockLog[]
  /** Замер: уже готовые результаты заданий. */
  partial: Partial<ProbeRecord>
  /** Ход «Дворца» внутри подхода (маршрут, время ожидания, ответы). */
  palace?: PalaceSave
}

export interface Pending { c: number; t: number }
export interface TrainingData {
  /** Уровень игрока по заданиям, 1..20. */
  levels: Record<string, number>
  /** Накопленные ответы, пока не набралось 10 для решения «лесенки». */
  acc: Record<string, Pending>
  /** История подходов. */
  blocks: SetRecord[]
  /** Дни тренировок: 0 — воскресенье … 6 — суббота. */
  days: number[]
  session: TrainSession | null
  /** Даты законченных тренировок и замеров. */
  done: string[]
  /** Задания прошлой тренировки (для подбора без повторов подряд). */
  lastPlan: string[]
}
