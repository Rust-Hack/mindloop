/** Общие свойства заданий тренировки: зерно набора, уровень, сколько попыток, с какой начать (после выхода). */
export interface TaskProps {
  seed: string
  level: number
  rounds: number
  startAt: number
  onAnswer: (ok: boolean) => void
  onDone: () => void
}
