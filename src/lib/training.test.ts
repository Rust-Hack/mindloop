import { describe, expect, it } from 'vitest'
import { mulberry32 } from './daily'
import { L_START } from './ladder'
import { FAMILY, POOL, SETS_PER_BLOCK, setRounds } from './tasks'
import { completeSet, emptyTraining, newSession, pickPlan, pickShort, recordAnswer, setsIn, swapTask, taskOf, activeProbe, activeTrain, endEarly, isEmptyStart, weakTask } from './training'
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
  it('открыл и не ответил — занятие не начато; завершил раньше — не день тренировки, но блоки сохранены', () => {
    let t = emptyTraining()
    const plan = ['find', 'shift', 'count', 'next']
    t = { ...t, session: newSession('train', '2026-12-07', 'abc', plan, t) }
    expect(isEmptyStart(t.session!)).toBe(true)
    expect(activeTrain(t)).toBeNull()
    expect(activeTrain({ ...t, session: recordAnswer(t.session!, false, 10) })).not.toBeNull()
    t = play(play(t, 1).training, 1).training
    const e = endEarly(t)
    expect(e.session).toBeNull()
    expect(e.done).toEqual([])
    expect(e.blocks).toHaveLength(2)
    expect(e.levels.find).toBe(L_START + 1)
    expect(e.lastPlan).toEqual(['find', 'shift'])
  })
  it('замер и тренировка лежат отдельно и друг друга не блокируют', () => {
    const t = emptyTraining()
    const probe = { ...newSession('probe', '2026-12-07', 'probe', ['stop', 'rulefind', 'back'], t), block: 1 }
    const train = recordAnswer(newSession('train', '2026-12-07', 'abc', ['find', 'shift', 'count', 'next'], t), true, 10)
    const both = { ...t, probe, session: train }
    expect(activeProbe(both)?.kind).toBe('probe')
    expect(activeTrain(both)?.kind).toBe('train')
  })
})

describe('короткая тренировка', () => {
  const day = (date: string, find: number, count: number) => ({ [date]: { date, memorized: false, yesterday: null, tasks: { find: { correct: find, total: 6 }, count: { correct: count, total: 6 } } } })
  it('первое задание — где недавно ошибался (от двух ошибок за 7 дней), второе — из другой группы', () => {
    const t = emptyTraining()
    expect(weakTask(t, day('2026-12-21', 5, 4), '2026-12-21')).toBe('count')
    expect(weakTask(t, day('2026-12-21', 5, 5), '2026-12-21')).toBeNull() // по одной ошибке — случайность
    expect(weakTask(t, day('2026-12-14', 5, 1), '2026-12-21')).toBeNull() // давно
    expect(weakTask({ ...t, blocks: [{ date: '2026-12-20', task: 'shift', level: 4, correct: 9, total: 20 }] }, day('2026-12-21', 5, 4), '2026-12-21')).toBe('shift')
    for (let k = 1; k < 200; k++) {
      const plan = pickShort(t, k % 2 ? 'count' : null, mulberry32(k))
      expect(plan).toHaveLength(2)
      if (k % 2) expect(plan[0]).toBe('count')
      expect(FAMILY[plan[0] as string]).not.toBe(FAMILY[plan[1] as string])
    }
  })
  it('по два подхода на задание; конец записывается отдельно от полных', () => {
    expect(POOL.map((id) => setsIn(id, false, 'short'))).toEqual([2, 2, 2, 2, 2, 2, 1])
    let t = emptyTraining()
    t = { ...t, session: newSession('train', '2026-12-21', 'k', ['count', 'find'], t, 'short') }
    let last = null as ReturnType<typeof completeSet> | null
    for (let k = 0; k < 4; k++) {
      let s = t.session!
      for (let i = 0; i < 10; i++) s = recordAnswer(s, true, 10)
      last = completeSet({ ...t, session: s }, '2026-12-21')
      t = last.training
    }
    expect(last?.sessionFinished).toBe(true)
    expect(t).toMatchObject({ short: ['2026-12-21'], done: [], lastPlan: ['count', 'find'] })
    expect(t.levels.count).toBeGreaterThan(L_START) // лесенка та же
  })
  it('две старые ошибки не управляют неделей: 10 верных подряд их снимают, две новые возвращают', () => {
    const set = (date: string, correct: number, total = 10, over = {}) => ({ date, task: 'count', level: 6, correct, total, ...over })
    const weak = (blocks: ReturnType<typeof set>[], days = {}, on = '2026-12-22') => weakTask({ ...emptyTraining(), blocks }, days, on)
    expect(weak([set('2026-12-21', 8)])).toBe('count')
    expect(weak([set('2026-12-21', 8), set('2026-12-22', 10)])).toBeNull()
    expect(weak([set('2026-12-21', 8), set('2026-12-22', 5, 5)])).toBe('count') // пять верных — ещё мало
    expect(weak([set('2026-12-21', 8), set('2026-12-22', 5, 5), set('2026-12-22', 5, 5)])).toBeNull()
    expect(weak([set('2026-12-21', 8), set('2026-12-22', 10), set('2026-12-22', 9)])).toBeNull() // одна новая — случайность
    expect(weak([set('2026-12-21', 8), set('2026-12-22', 10), set('2026-12-22', 9), set('2026-12-22', 9)])).toBe('count')
    // вызов: раньше чистого подхода — отработан, позже — нет; в один день судим, только если порядок известен
    const call = (d: string) => day(d, 6, 4)
    expect(weak([set('2026-12-22', 10)], call('2026-12-21'))).toBeNull()
    expect(weak([set('2026-12-21', 10)], call('2026-12-22'))).toBe('count')
    expect(weak([set('2026-12-22', 10)], call('2026-12-22'))).toBe('count')
    expect(weak([set('2026-12-22', 10, 10, { called: true })], call('2026-12-22'))).toBeNull()
    // другое задание чистый подход не оправдывает
    expect(weakTask({ ...emptyTraining(), blocks: [{ ...set('2026-12-22', 10), task: 'find' }] }, day('2026-12-21', 6, 4), '2026-12-22')).toBe('count')
  })
  it('короткая тренировка не зовёт повторить «Где мигнуло» из-за ошибок по прежним правилам', () => {
    const b = (gen?: 2) => ({ date: '2026-12-22', task: 'blink', level: 4, correct: 5, total: 10, ...(gen ? { gen } : {}) })
    const d = (blinkGen?: 2) => ({ '2026-12-22': { date: '2026-12-22', memorized: false, yesterday: null, tasks: { blink: { correct: 3, total: 8 } }, ...(blinkGen ? { blinkGen } : {}) } })
    expect(weakTask({ ...emptyTraining(), blocks: [b()] }, d(), '2026-12-22')).toBeNull()
    expect(weakTask({ ...emptyTraining(), blocks: [b(2)] }, {}, '2026-12-22')).toBe('blink')
    expect(weakTask(emptyTraining(), d(2), '2026-12-22')).toBe('blink')
  })
  it('неудачная проба из подбора — не «недавно ошибался»; старые подходы без метки не трогаем', () => {
    const e = emptyTraining()
    const run = (task: string, q: number, results: number[], rounds: number) => {
      let t = { ...e, levels: { [task]: 6 }, trials: { [task]: { q, s: 6, on: true as const } } }
      let s = { ...t, session: newSession('train', '2026-12-21', 'k', [task, 'find'], t) }
      for (const ok of results) {
        let x = s.session!
        for (let i = 0; i < rounds; i++) x = recordAnswer(x, i < ok, rounds)
        s = completeSet({ ...s, session: x }, '2026-12-21', false, true).training as typeof s
      }
      t = s
      return t
    }
    const one = run('count', 15, [7], 10)
    expect(one.blocks).toEqual([{ date: '2026-12-21', task: 'count', level: 15, correct: 7, total: 10, back: true, called: true, gen: 2 }])
    expect(weakTask(one, {}, '2026-12-21')).toBeNull()
    expect(weakTask({ ...one, blocks: one.blocks.map(({ back: _b, ...b }) => { void _b; return b }) }, {}, '2026-12-21')).toBe('count')
    // решение набралось за два коротких подхода — помечены оба, прежний подход на своём уровне цел
    const two = run('order', 12, [3, 3], 5)
    expect(two.blocks.map((b) => [b.level, b.back])).toEqual([[12, true], [12, true]])
    // проба удалась — это обычные ответы
    expect(run('count', 15, [8], 10).blocks[0]).toMatchObject({ fit: true })
    expect(run('count', 15, [8], 10).blocks[0]).not.toHaveProperty('back')
  })
  it('замена в короткой: в любой паре и на любом месте два задания остаются из разных групп, второе не меняется', () => {
    const e = emptyTraining()
    for (const a of POOL) for (const b of POOL) {
      if (FAMILY[a] === FAMILY[b]) continue
      const t = { ...e, session: newSession('train', '2026-12-21', 'k', [a, b], e, 'short') }
      for (const i of [0, 1]) for (let k = 1; k <= 1000; k++) {
        const p = swapTask(t, i, mulberry32(k)).session!.plan
        if (p[1 - i] !== [a, b][1 - i] || p[i] === [a, b][i] || FAMILY[p[0] as string] === FAMILY[p[1] as string]) throw new Error(`${a}+${b}, место ${i}, строка ${k}: ${p.join('+')}`)
      }
    }
    // полная тренировка: правило прежнее — любое задание, которого в плане нет
    const full = { ...e, session: newSession('train', '2026-12-21', 'k', ['count', 'blink', 'find', 'shift'], e) }
    expect(new Set(Array.from({ length: 200 }, (_, k) => swapTask(full, 0, mulberry32(k + 1)).session!.plan[0]))).toEqual(new Set(['next', 'order', 'palace']))
  })
  it('заменить можно только до начала; вместо задания — другое, которого в плане нет', () => {
    const e = emptyTraining()
    const t = { ...e, levels: { palace: 9 }, session: newSession('train', '2026-12-21', 'k', ['count', 'find'], e, 'short') }
    for (let k = 1; k < 60; k++) {
      const p = swapTask(t, 0, mulberry32(k)).session!
      expect(p.plan[1]).toBe('find')
      expect(['count', 'find']).not.toContain(p.plan[0])
      expect(p.blockFrom).toBe(p.plan[0] === 'palace' ? 9 : L_START)
    }
    const begun = { ...t, session: recordAnswer(t.session, true, 10) }
    expect(swapTask(begun, 0, mulberry32(1))).toBe(begun)
  })
})
