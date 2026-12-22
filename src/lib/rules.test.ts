// «Счёт»: с какими вариантами ответа сыграно и что с чем можно сравнивать. План Mindloop 1.3, раздел 2.
import { beforeEach, describe, expect, it } from 'vitest'
import { factLine } from './trainResult'
import { accept, arm, cancelTrial, completeSet, countGen, emptyTraining, keepTrial, newSession, recordAnswer, trialChanged } from './training'
import type { SetRecord, TrainingData } from './trainTypes'
import { emptySave, STORAGE_KEY, loadSave, resetMemoryForTests, writeSave } from '../storage'

const D = '2026-12-22'
const set = (correct: number, gen?: 1 | 2, level = 8, over: Partial<SetRecord> = {}): SetRecord => ({ date: D, task: 'count', level, correct, total: 10, ...(gen ? { gen } : {}), ...over })
const fact = (prev: SetRecord, now: SetRecord) => factLine({ ...emptyTraining(), blocks: [prev, now] }, [{ task: now.task, correct: now.correct, total: 10, from: now.level, to: now.level }])
const TEXT = 'Счёт на лету · последний подход на уровне 8. Сейчас 8 из 10, в прошлый раз 9 из 10.'

describe('сравнение подходов', () => {
  it('одинаковые известные правила — сравниваем, даже в один день; разные или неизвестные — молчим', () => {
    expect(fact(set(9, 2), set(8, 2))).toBe(TEXT)
    expect(fact(set(9, 1), set(8, 1))).toBe(TEXT)
    expect(fact(set(9, 1), set(8, 2))).toBe('')
    expect(fact(set(9), set(8, 2))).toBe('')
    expect(fact(set(9), set(8))).toBe('')
  })
  it('до 5-го уровня варианты одни и те же, с 6-го — уже нет; другие задания не затронуты', () => {
    expect(fact(set(9, undefined, 5), set(8, 2, 5))).toContain('на уровне 5')
    expect(fact(set(9, undefined, 6), set(8, 2, 6))).toBe('')
    expect(fact(set(9, undefined, 8, { task: 'find' }), set(8, undefined, 8, { task: 'find' }))).toContain('Найди на месте · последний подход')
  })
  it('«Где мигнуло»: подходы до и после смены правил не сравниваем и на низких уровнях', () => {
    const b = (c: number, gen?: 2) => set(c, gen, 4, { task: 'blink' })
    expect(fact(b(9), b(5, 2))).toBe('')
    expect(fact(b(9, 2), b(5, 2))).toContain('в прошлый раз 9 из 10')
  })
  it('«стало труднее» тоже не говорим про разные правила', () => {
    expect(fact(set(10, 2, 6), set(9, 2, 15))).toContain('Верно 9 из 10.')
    expect(fact(set(10, 1, 6), set(9, 2, 15))).toBe('')
  })
})

const play = (t: TrainingData, ok: number): TrainingData => {
  let s = t.session!
  for (let i = 0; i < 10; i++) s = recordAnswer(s, i < ok, 10)
  return completeSet({ ...t, session: s }, D).training
}
const begin = (t0: TrainingData, old = false): TrainingData => {
  const t = arm(t0, 'count')
  const { gen, ...s } = newSession('train', D, 'x', ['count', 'find'], t, 'short')
  return { ...t, session: old ? s : { ...s, gen: gen as 2 } }
}

describe('правила подхода', () => {
  it('новое занятие — новые варианты, начатое в прошлой версии — прежние; у других заданий метки нет', () => {
    expect(play(begin(emptyTraining()), 8).blocks[0]).toMatchObject({ gen: 2 })
    expect(play(begin(emptyTraining(), true), 8).blocks[0]).toMatchObject({ gen: 1 })
    const f = { ...emptyTraining(), session: newSession('train', D, 'x', ['find', 'count'], emptyTraining(), 'short') }
    expect(play(f, 8).blocks[0]).not.toHaveProperty('gen')
  })
  it('пробу проверяем на тех вариантах, с которыми подбирали; дальше — правила занятия', () => {
    const t = begin({ ...emptyTraining(), levels: { count: 6 }, trials: { count: { q: 15, s: 6, gen: 1 } } })
    expect(countGen(t)).toBe(1)
    const one = play(t, 9)
    expect(one.levels.count).toBe(15)
    expect(countGen(one)).toBe(2)
    expect(play(one, 9).blocks.map((b) => b.gen)).toEqual([1, 2])
    expect(accept(emptyTraining(), [{ id: 'count', q: 15, s: 6, fresh: false }]).trials.count).toEqual({ q: 15, s: 6, gen: 2 })
  })
  it('неизвестные варианты: спрашиваем до первого ответа; 1–5 — не спрашиваем', () => {
    const t = begin({ ...emptyTraining(), levels: { count: 5 }, trials: { count: { q: 15, s: 5 } } })
    expect(trialChanged(t, 'count')).toBe(true)
    expect(trialChanged(keepTrial(t, 'count'), 'count')).toBe(false)
    expect(cancelTrial(t, 'count')).toMatchObject({ trials: {}, session: { blockFrom: 5 } })
    expect(trialChanged({ ...t, session: { ...t.session!, done: 1 } }, 'count')).toBe(false)
    expect(trialChanged(begin({ ...emptyTraining(), trials: { count: { q: 1, s: 4, fresh: true } } }), 'count')).toBe(false)
  })
})

describe('чтение старых сохранений', () => {
  const mem = new Map<string, string>()
  beforeEach(() => {
    mem.clear()
    resetMemoryForTests()
    globalThis.localStorage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) } as unknown as Storage
  })
  const raw = (schema: number, training: Partial<TrainingData>) => JSON.stringify({ ...emptySave(), schema, training: { ...emptyTraining(), ...training } })
  it('схема 6: проба на прежних вариантах; схема 7 без метки — неизвестно; уровни и история те же после повторной записи', () => {
    const tr = { levels: { count: 5 }, blocks: [set(9), set(8, undefined, 5)], trials: { count: { q: 15, s: 5 }, blink: { q: 8, s: 4 } } }
    mem.set(STORAGE_KEY, raw(6, tr))
    let s = loadSave()
    expect(s.training.trials).toEqual({ count: { q: 15, s: 5, gen: 1 } })
    writeSave(s)
    s = loadSave()
    expect(s.training).toMatchObject({ levels: tr.levels, trials: { count: { gen: 1 } } })
    expect(s.training.blocks).toEqual(tr.blocks)
    mem.set(STORAGE_KEY, raw(7, tr))
    resetMemoryForTests()
    expect(loadSave().training.trials.count).toEqual({ q: 15, s: 5 })
  })
  it('метка подхода и ошибки переживает запись', () => {
    const s = emptySave()
    writeSave({ ...s, training: { ...s.training, blocks: [set(9, 1), set(8, 2)] } })
    expect(loadSave().training.blocks.map((b) => b.gen)).toEqual([1, 2])
  })
})
