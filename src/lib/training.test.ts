import { describe, expect, it } from 'vitest'
import { mulberry32 } from './daily'
import { L_START } from './ladder'
import { POOL, SETS_PER_BLOCK, setRounds } from './tasks'
import { completeSet, emptyTraining, newSession, pickPlan, recordAnswer, setsIn, taskOf } from './training'
import type { TrainingData } from './trainTypes'

describe('подбор заданий тренировки', () => {
  it('4 разных задания из пула из 7', () => {
    expect(POOL).toHaveLength(7)
    const t = emptyTraining()
    for (let i = 1; i <= 50; i++) {
      const plan = pickPlan(t, mulberry32(i))
      expect(plan).toHaveLength(4)
      expect(new Set(plan).size).toBe(4)
      expect(plan.every((id) => POOL.includes(id as never))).toBe(true)
    }
  })
  it('слабое выбирается чаще сильного', () => {
    const t: TrainingData = { ...emptyTraining(), levels: { find: 2, blink: 18 } }
    let find = 0, blink = 0
    for (let i = 1; i <= 1500; i++) {
      const plan = pickPlan(t, mulberry32(i))
      if (plan.includes('find')) find++
      if (plan.includes('blink')) blink++
    }
    expect(find).toBeGreaterThan(blink * 1.2)
  })
  it('без повторов подряд: первое не равно последнему из прошлой тренировки, прошлые реже', () => {
    const t: TrainingData = { ...emptyTraining(), lastPlan: ['find', 'shift', 'count', 'palace'] }
    const seen: Record<string, number> = {}
    for (let i = 1; i <= 1000; i++) {
      const plan = pickPlan(t, mulberry32(i))
      expect(plan[0]).not.toBe('palace')
      for (const id of plan) seen[id] = (seen[id] ?? 0) + 1
    }
    const prev = ['find', 'shift', 'count', 'palace'].reduce((s, id) => s + (seen[id] ?? 0), 0) / 4
    const fresh = ['blink', 'next', 'order'].reduce((s, id) => s + (seen[id] ?? 0), 0) / 3
    expect(fresh).toBeGreaterThan(prev * 1.2)
  })
  it('блоки по 5–7 минут: разумное число подходов', () => {
    for (const id of POOL) {
      expect(SETS_PER_BLOCK[id]).toBeGreaterThan(0)
      expect(setRounds(id, 10)).toBeGreaterThanOrEqual(5)
    }
  })
})

describe('ход тренировки и продолжение', () => {
  const play = (t: TrainingData, okShare: number, short = true) => {
    // играет один подход: ok по доле, затем закрывает подход
    const s = t.session!
    const rounds = setRounds(taskOf(s), t.levels[taskOf(s)] ?? L_START)
    let cur = s
    for (let i = 0; i < rounds; i++) cur = recordAnswer(cur, i < Math.round(rounds * okShare), rounds)
    return completeSet({ ...t, session: cur }, '2026-12-07', short)
  }
  it('сохранённый ход переживает «выход»: после сериализации блок, подход и ответы те же', () => {
    let t = emptyTraining()
    t = { ...t, session: newSession('train', '2026-12-07', 'abc', ['find', 'shift', 'count', 'next'], t) }
    let s = t.session!
    s = recordAnswer(s, true, 10)
    s = recordAnswer(s, false, 10)
    t = { ...t, session: s }
    const back: TrainingData = JSON.parse(JSON.stringify(t))
    expect(back.session).toMatchObject({ block: 0, set: 0, done: 2, correct: 1 })
    expect(recordAnswer(back.session!, true, 10).done).toBe(3)
  })
  it('лишние ответы сверх подхода не принимаются', () => {
    const t = emptyTraining()
    let s = newSession('train', '2026-12-07', 'x', ['find', 'shift', 'count', 'next'], t)
    for (let i = 0; i < 15; i++) s = recordAnswer(s, true, 10)
    expect(s.done).toBe(10)
  })
  it('прохождение четырёх блоков: уровень растёт при 100%, занятие закрывается, прошлый план запоминается', () => {
    let t = emptyTraining()
    const plan = ['find', 'shift', 'count', 'next']
    t = { ...t, session: newSession('train', '2026-12-07', 'abc', plan, t) }
    for (let b = 0; b < 4; b++) {
      expect(t.session!.block).toBe(b)
      const r = play(t, 1)
      t = r.training
      expect(r.blockFinished).toBe(true)
      expect(r.sessionFinished).toBe(b === 3)
    }
    expect(t.levels.find).toBe(L_START + 1)
    expect(t.session!.log).toHaveLength(4)
    expect(t.session!.log[0]).toMatchObject({ task: 'find', from: L_START, to: L_START + 1 })
    expect(t.done).toEqual(['2026-12-07'])
    expect(t.lastPlan).toEqual(plan)
    expect(t.blocks).toHaveLength(4)
  })
  it('при 50% верных уровень опускается, но не ниже 1', () => {
    let t = emptyTraining()
    t = { ...t, levels: { find: 1 }, session: newSession('train', '2026-12-07', 'abc', ['find', 'shift', 'count', 'next'], t) }
    const r = play(t, 0.5)
    expect(r.training.levels.find).toBe(1)
    t = { ...emptyTraining(), levels: { find: 6 } }
    t = { ...t, session: newSession('train', '2026-12-07', 'abc', ['find', 'shift', 'count', 'next'], t) }
    expect(play(t, 0.5).training.levels.find).toBe(5)
  })
  it('короткие подходы («Повтори порядок», 5 из 5) копятся до 10 и только потом двигают уровень', () => {
    let t = emptyTraining()
    t = { ...t, session: newSession('train', '2026-12-07', 'abc', ['order', 'find', 'count', 'next'], t) }
    const first = completeSet({ ...t, session: { ...t.session!, done: 5, correct: 5 } }, '2026-12-07', false)
    expect(first.training.levels.order).toBe(L_START)
    const second = completeSet({ ...first.training, session: { ...first.training.session!, done: 5, correct: 5 } }, '2026-12-07', false)
    expect(second.training.levels.order).toBe(L_START + 1)
  })
  it('в блоке столько подходов, сколько задано, в коротком режиме один', () => {
    expect(setsIn('find', false)).toBe(5)
    expect(setsIn('find', true)).toBe(1)
  })
})
