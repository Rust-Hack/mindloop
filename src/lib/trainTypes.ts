// Типы тренировки и контрольного замера (хранятся в mindloop.v1, схема 2).
export type TrainId = 'find' | 'blink' | 'shift' | 'count' | 'next' | 'order' | 'palace'
export type ProbeId = 'stop' | 'rulefind' | 'back'

/** Итог одного подхода (10 попыток; у «Дворца» и «Повтори порядок» подход меньше). */
export interface SetRecord { date: string; task: string; level: number; correct: number; total: number; /** На этом подходе принят уровень из подбора: скачок до него — выбор игрока, а не рост. */ fit?: true; /** Проба уровня из подбора не удалась, вернулись на свой: «недавно ошибался» по ней не считаем. */ back?: true; /** Вызов этого дня к концу подхода был уже сыгран. Нет метки — порядок неизвестен. */ called?: true; /** «Счёт»: с какими вариантами ответа сыгран (CountGen). «Где мигнуло»: 2 — новые правила (BLINK_GEN). Нет метки — неизвестно. */ gen?: 1 | 2 }
/** Итог блока тренировки: что играл и как сдвинулся уровень. */
export interface BlockLog { task: string; correct: number; total: number; from: number; to: number; /** Пробовали этот уровень из подбора и вернулись на свой. */ back?: number }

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
  /** Короткая тренировка; без поля — полная. */
  format?: 'short'
  /** Вид вариантов в «Счёте» (CountGen). Нет поля — занятие начато до версии 1.3 и доигрывается со старыми. */
  gen?: 2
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
  /** В этом блоке уровень из подбора не подошёл (какой пробовали). */
  back?: number
  /** Метка «Итогов теста»: 1 — занятие начато во время теста, 0 — раньше, в счёт не идёт. */
  pt?: 0 | 1
}

/** Уровень из подбора, который игрок принял, но обычные ответы ещё не проверили. Сохранённый уровень при этом прежний. */
export interface Trial {
  /** Уровень на пробу и сохранённый уровень, от которого подбирали. */
  q: number
  s: number
  /** Задание было новым: сохранённого уровня нет, s — обычный старт. */
  fresh?: true
  /** Проба идёт: с этого блока играем на q, и накопленные ответы относятся к q. */
  on?: true
  /** Пока доигрывали начатый уровень, он понизился: предложение ждёт нового «да». */
  stale?: true
  /** «Счёт»: с какими вариантами ответа подбирали уровень; на них же и проверяем. Нет метки — неизвестно, спросим. */
  gen?: 1 | 2
  /** Метка «Итогов теста». */
  pt?: 1
}

export interface Pending { c: number; t: number }
export interface TrainingData {
  /** Уровень игрока по заданиям, 1..20. */
  levels: Record<string, number>
  /** Накопленные ответы, пока не набралось 10 для решения «лесенки». */
  acc: Record<string, Pending>
  /** Принятые, но не проверенные уровни из подбора. */
  trials: Record<string, Trial>
  /** Когда отказался от «Хочешь попробовать сложнее?»: по этим заданиям неделю не предлагаем. */
  fitNo: Record<string, string>
  /** История подходов. */
  blocks: SetRecord[]
  /** Дни тренировок: 0 — воскресенье … 6 — суббота. */
  days: number[]
  session: TrainSession | null
  /** Начатый контрольный замер. Лежит отдельно: замер и тренировка друг друга не блокируют. */
  probe: TrainSession | null
  /** Даты полностью законченных тренировок (все блоки). */
  done: string[]
  /** Даты коротких тренировок: свой счёт, с полными не складываем. */
  short: string[]
  /** Задания прошлой тренировки (для подбора без повторов подряд). */
  lastPlan: string[]
}
