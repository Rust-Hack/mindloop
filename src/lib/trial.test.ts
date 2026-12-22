// Уровень из подбора: проверка обычными ответами, возврат, накопленные ответы, отмена. План Mindloop 1.1, раздел 2.5.
import { describe, expect, it } from 'vitest'
import { setRounds } from './tasks'
import { accept, arm, cancelTrial, completeSet, emptyTraining, newSession, playLevel, recordAnswer, renewTrial, taskOf, trialBegun } from './training'
import type { TrainingData } from './trainTypes'

const D = '2026-12-21'
const base = (levels: Record<string, number>, extra: Partial<TrainingData> = {}): TrainingData => ({ ...emptyTraining(), levels, ...extra })
/** Начать короткую с этими заданиями — как после подбора. */
const begin = (t0: TrainingData, plan: string[]): TrainingData => { const t = arm(t0, plan[0] as string); return { ...t, session: newSession('train', D, 'x', plan, t, 'short') } }
/** Сыграть подход: столько верных. Сохранение и чтение между ответами — как при перезапуске. */
function play(t: TrainingData, ok: number) {
  const id = taskOf(t.session!)
  const n = setRounds(id, playLevel(t, id))
  let cur = t
  for (let i = 0; i < n; i++) cur = JSON.parse(JSON.stringify({ ...cur, session: recordAnswer(cur.session!, i < ok, n) })) as TrainingData
  return completeSet(cur, D)
}
const q15 = [{ id: 'count', q: 15, s: 6, fresh: false }]

describe('уровень из подбора', () => {
  it('принятие не меняет сохранённые уровни; второе предложение можно не брать', () => {
    const t = accept(base({ count: 6, blink: 6 }), q15)
    expect(t.levels).toEqual({ count: 6, blink: 6 })
    expect(t.trials).toEqual({ count: { q: 15, s: 6, gen: 2 } })
    const s = begin(t, ['count', 'blink'])
    expect(s.session!.blockFrom).toBe(15)
    expect([playLevel(s, 'count'), playLevel(s, 'blink')]).toEqual([15, 6])
  })

  it('9 из 10 на 15-м — остаётся 15; 10 из 10 — дальше 16; 7 из 10 — снова 6 без лишнего минуса', () => {
    const t = begin(accept(base({ count: 6 }), q15), ['count', 'blink'])
    const keep = play(t, 9)
    expect(keep.training.levels.count).toBe(15)
    expect(keep.training.trials).toEqual({})
    expect(keep.training.blocks[0]).toMatchObject({ level: 15, correct: 9, fit: true })
    expect(play(t, 10).training.levels.count).toBe(16)
    const back = play(t, 7)
    expect(back.training.levels.count).toBe(6)
    expect(back.training.trials).toEqual({})
    expect(back.training.blocks).toEqual([{ date: D, task: 'count', level: 15, correct: 7, total: 10, back: true, gen: 2 }]) // сыгранное остаётся в истории, но помечено
    expect(back).toMatchObject({ moved: 0, tried: { q: 15, s: 6, back: true } })
    // дальше — обычная лесенка от 6
    expect(play(back.training, 10).training.levels.count).toBe(7)
    const end = play(back.training, 9).training
    expect(end.session!.log[0]).toMatchObject({ task: 'count', back: 15, to: 6 })
  })

  it('новичок: уровень ниже старта решает обычная лесенка; высокий не подошёл — записи уровня так и нет', () => {
    const low = begin(accept(base({}), [{ id: 'count', q: 1, s: 4, fresh: true }]), ['count', 'blink'])
    expect(play(low, 10).training.levels.count).toBe(2)
    expect(play(low, 5).training.levels.count).toBe(1)
    const high = begin(accept(base({}), [{ id: 'count', q: 15, s: 4, fresh: true }]), ['count', 'blink'])
    expect(play(high, 5).training.levels).not.toHaveProperty('count')
    expect(play(high, 9).training.levels.count).toBe(15)
  })

  it('накопленные ответы: 4/5 на шестом сначала доигрываем до 9/10, проба — со следующего блока', () => {
    const t = begin(accept(base({ order: 6 }, { acc: { order: { c: 4, t: 5 } } }), [{ id: 'order', q: 13, s: 6, fresh: false }]), ['order', 'count'])
    expect(playLevel(t, 'order')).toBe(6)
    const one = play(t, 5)
    expect(one.decided).toMatchObject({ correct: 9, total: 10, level: 6 })
    expect(one.training.trials.order).toEqual({ q: 13, s: 6 })
    // следующие подходы этого же блока — всё ещё на прежнем уровне
    expect(playLevel(one.training, 'order')).toBe(6)
    const next = begin({ ...one.training, session: null }, ['order', 'count'])
    expect(playLevel(next, 'order')).toBe(13)
    // пять ответов пробы копятся отдельно и переживают новый вход
    const five = play(next, 4)
    expect(five.decided).toBeNull()
    expect(five.training.acc.order).toEqual({ c: 4, t: 5 })
    expect(five.training.levels.order).toBe(6)
    const ten = play(five.training, 5)
    expect(ten.decided).toMatchObject({ correct: 9, total: 10 })
    expect(ten.training.levels.order).toBe(13)
  })

  it('«Дворец»: семь мест и ещё семь — решение после второго маршрута', () => {
    const t = begin(accept(base({ palace: 6 }), [{ id: 'palace', q: 8, s: 6, fresh: false }]), ['palace', 'count'])
    const a = play(t, 7)
    expect(a.decided).toBeNull()
    const again = begin({ ...a.training, session: null }, ['palace', 'count'])
    expect(playLevel(again, 'palace')).toBe(8)
    expect(play(again, 5).training.levels.palace).toBe(8) // 12 из 14 — 86%
    expect(play(again, 4).training.levels.palace).toBe(6) // 11 из 14 — ниже 80%
  })

  it('пока ждали: дорос — предложение снято, подрос — страховка выше, понизился — спросим заново', () => {
    const wait = (level: number, c: number, q = 7) => play(begin(accept(base({ order: level }, { acc: { order: { c, t: 5 } } }), [{ id: 'order', q, s: level, fresh: false }]), ['order', 'count']), c === 0 ? 0 : 5).training
    expect(wait(6, 5).trials).toEqual({}) // дорос до 7
    expect(wait(6, 5, 13).trials.order).toEqual({ q: 13, s: 7 })
    const down = wait(6, 0, 13)
    expect(down.levels.order).toBe(5)
    expect(down.trials.order).toMatchObject({ stale: true })
    expect(arm(down, 'order')).toBe(down) // сама не включится
    const yes = renewTrial(down, 'order')
    expect(yes.trials.order).toEqual({ q: 13, s: 5 })
  })

  it('отменить можно до первого ответа; потом — только доиграть до решения', () => {
    const t = begin(accept(base({ count: 6 }), q15), ['count', 'blink'])
    expect(trialBegun(t, 'count')).toBe(false)
    const off = cancelTrial(t, 'count')
    expect(off.trials).toEqual({})
    expect(off.session!.blockFrom).toBe(6)
    const one = { ...t, session: recordAnswer(t.session!, true, 10) }
    expect(trialBegun(one, 'count')).toBe(true)
    expect(cancelTrial(one, 'count')).toBe(one)
  })

  it('две пробы независимы, а без проб лесенка прежняя', () => {
    const t = begin(accept(base({ count: 6, blink: 6 }), [...q15, { id: 'blink', q: 8, s: 6, fresh: false }]), ['count', 'blink'])
    let r = play(t, 7).training
    r = play(r, 9).training
    expect(taskOf(r.session!)).toBe('blink')
    expect(playLevel(r, 'blink')).toBe(8)
    r = play(r, 9).training
    expect(r.levels).toEqual({ count: 6, blink: 8 })
    const plain = begin(base({ count: 6 }), ['count', 'blink'])
    expect(play(plain, 7).training.levels.count).toBe(5)
    expect(play(plain, 7).training.blocks[0]).not.toHaveProperty('fit')
  })
})
