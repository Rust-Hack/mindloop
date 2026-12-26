// Тестовый вход window.mindloop (есть только при ?test=1), см. src/state.ts.
interface CapsuleSave { day: string; pairs: { word: string; glyph: string; story?: string; back?: boolean }[]; forecast?: number | null; answers: { glyph: string | null; hinted: boolean }[]; hintNow: boolean }
interface MindloopTestApi {
  date(): string
  setDate(d: string): void
  setClock(t: string): void
  setSaved(): void
  inject(p: Record<string, unknown>): void
  save(): { shields: string[]; past: Record<string, { correct: number; total: number }>; seenHowTo: Record<string, boolean>; pilot: { start: string; last: string; over?: boolean; gap?: boolean; days: number[]; calls: { started: number; answered: number; done: number }; stop?: string; caps: Record<string, number>; week: number[]; first?: Record<string, number | boolean>; fit: Record<string, number>; short: Record<string, number>; full: Record<string, number>; review: Record<string, number>; later: number[]; piggy: { secs: number; runs: number } } | null; capsule: CapsuleSave | null; capsules: Record<string, unknown>[]; carry: { word: string; glyph: string } | null; capsuleSize: number; cards: { id: string; set: string; box: number; due: string; seen: number; last: string; pick?: number }[]; misses: { date: string; from: string; late: boolean; done?: boolean }[]; piggy: { sets: string[]; day: string; newDone: number; revDone: number; revOk: number }; training: { levels: Record<string, number>; days: number[]; done: string[]; short: string[]; blocks: { date: string; task: string; level: number; correct: number; total: number; fit?: boolean }[]; acc: Record<string, { c: number; t: number }>; trials: Record<string, { q: number; s: number; fresh?: boolean; on?: boolean; stale?: boolean; pt?: number }>; fitNo: Record<string, string>; session: { block: number; set: number; done: number; correct: number; kind: string; plan: string[]; gen?: number; format?: string; blockFrom: number; log: unknown[]; palace?: { phase: string; i: number } } | null }; probes: { date: string; index: number; stop?: { acc: number }; back?: { span: number } }[]; schema: number; friends: { on: boolean | null; device: string; secret: string; name: string; nameDue?: true; invite: string; pending: string; since: string; chats: string[]; sent: string[]; notice: string; cache: { day: string; played: number; total: number } | null }; progress: { done: number; correct: number; n: number; date: string } | null; old: { done: number; correct: number; n: number; date: string } | null; days: Record<string, { tasks: Record<string, { correct: number; total: number } | undefined>; yesterday: { correct: number; total: number } | null }> }
  net?: { offline(on: boolean): void; delay(ms: number): void; reset(): void; log: string[] }
  reset(): void
  loadDemo(includeToday?: boolean): void
  share: { last: string | null }
  pairQuestion(date: string, i: number): { word: string; options: string[]; answer: string }
}
interface Window {
  mindloop?: MindloopTestApi
}
