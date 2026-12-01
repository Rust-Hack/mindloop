// Тестовый вход window.mindloop (есть только при ?test=1), см. src/state.ts.
interface MindloopTestApi {
  date(): string
  setDate(d: string): void
  inject(p: Record<string, unknown>): void
  save(): { cards: { id: string; set: string; box: number; due: string; seen: number; last: string }[]; piggy: { sets: string[]; day: string; newDone: number; revDone: number; revOk: number }; training: { levels: Record<string, number>; days: number[]; done: string[]; blocks: unknown[]; session: { block: number; set: number; done: number; correct: number; kind: string; log: unknown[] } | null }; probes: { date: string; index: number; stop?: { acc: number }; back?: { span: number } }[]; schema: number; progress: { done: number; correct: number; n: number; date: string } | null; days: Record<string, { tasks: { find?: { correct: number; total: number } }; yesterday: { correct: number; total: number } | null }> }
  reset(): void
  loadDemo(includeToday?: boolean): void
  share: { last: string | null }
  blinkTarget: { x: number; y: number } | null
  pairQuestion(date: string, i: number): { word: string; options: string[]; answer: string }
}
interface Window {
  mindloop?: MindloopTestApi
}
