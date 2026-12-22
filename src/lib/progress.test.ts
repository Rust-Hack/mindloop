import { describe, expect, it } from 'vitest'
import { STEP_TOTAL, completeStep, currentStep, recordAnswer, skipForOld, startProgress, stepsFor, toDayRecord, type Progress } from './progress'
import { emptySave, resetMemoryForTests, loadSave, updateSave, STORAGE_KEY } from '../storage'
import { vi } from 'vitest'

const answers = (p: Progress, oks: boolean[]) => oks.reduce(recordAnswer, p)

describe('ход вызова: выход и продолжение, без переигровки', () => {
  it('порядок шагов: с вчерашним начинается с вопросов, без него — с «Найди на месте»', () => {
    expect(stepsFor(false, 2)).toEqual(['find', 'capsule', 'blink', 'count'])
    expect(stepsFor(true, 2)).toEqual(['yq', 'find', 'capsule', 'blink', 'count']) // пары, показанные прошлой версией, спросим один раз
    // начатый в прошлой версии вызов идёт старым составом
    expect(stepsFor(true)).toEqual(['yq', 'find', 'pairs', 'blink', 'count', 'recall'])
    expect(stepsFor(false)).toEqual(['find', 'pairs', 'blink', 'count', 'recall'])
  })

  it('каждый ответ сохраняется в ходе, шаг закрывается результатом', () => {
    let p = startProgress('2026-12-01', false)
    p = answers(p, [true, false, true])
    expect(p).toMatchObject({ n: 0, done: 3, correct: 2 })
    p = answers(p, [true, true, true])
    const r = completeStep(p)
    expect(r.progress.tasks.find).toEqual({ correct: 5, total: 6 })
    expect(r.progress).toMatchObject({ n: 1, done: 0, correct: 0 })
    expect(r.finished).toBe(false)
  })

  it('ответов сверх числа в шаге не принимаем: переиграть нельзя', () => {
    let p = answers(startProgress('2026-12-01', false), Array(STEP_TOTAL.find).fill(false))
    const before = p
    p = recordAnswer(p, true)
    expect(p).toBe(before)
    expect(p.correct).toBe(0)
  })

  it('после выхода и возврата данные ответы не меняются (ход переживает перезагрузку)', () => {
    const s = new Map<string, string>()
    vi.stubGlobal('localStorage', { getItem: (k: string) => s.get(k) ?? null, setItem: (k: string, v: string) => void s.set(k, v), removeItem: (k: string) => void s.delete(k) })
    resetMemoryForTests()
    const p = answers(startProgress('2026-12-01', true), [false, false, true])
    updateSave({ ...emptySave(), progress: p })
    expect(JSON.parse(s.get(STORAGE_KEY)!).progress.done).toBe(3)
    resetMemoryForTests() // «закрыли приложение»
    const back = loadSave().progress
    expect(back).toEqual(p)
    expect(currentStep(back!)).toBe('yq')
    vi.unstubAllGlobals()
  })

  it('новый вызов: три задания и капсула, 20 ответов; старых пар в итоге нет', () => {
    let p = startProgress('2026-12-21', false)
    p = completeStep(answers(p, Array(6).fill(true))).progress
    expect(currentStep(p)).toBe('capsule')
    p = completeStep(p).progress // в капсуле ответов нет
    p = completeStep(answers(p, Array(8).fill(true))).progress
    const last = completeStep(answers(p, Array(6).fill(true)))
    expect(last.finished).toBe(true)
    expect(toDayRecord(last.progress)).toEqual({ date: '2026-12-21', memorized: false, yesterday: null, blinkGen: 2, tasks: { find: { correct: 6, total: 6 }, blink: { correct: 8, total: 8 }, count: { correct: 6, total: 6 } } })
  })

  it('старая попытка вне зачёта капсулу не собирает', () => {
    const p = skipForOld({ ...startProgress('2026-12-20', false), n: 1 })
    expect(currentStep(p)).toBe('blink')
  })

  it('вызов прошлой версии: итог дня собирается из шагов, назавтра спросим пары по-старому', () => {
    let p: Progress = { ...startProgress('2026-12-01', true), v: undefined }
    const play = (oks: boolean[]) => { p = completeStep(answers(p, oks)).progress }
    play([true, true, true, true, false]) // yq
    play(Array(6).fill(true)) // find
    p = completeStep(p).progress // pairs
    play(Array(8).fill(true)) // blink
    play([true, false, false, true, true, true]) // count
    const last = completeStep(answers(p, [true]))
    expect(last.finished).toBe(true)
    expect(toDayRecord(last.progress)).toEqual({
      date: '2026-12-01', memorized: true,
      yesterday: { correct: 4, total: 5 },
      blinkGen: 2,
      tasks: { find: { correct: 6, total: 6 }, blink: { correct: 8, total: 8 }, count: { correct: 4, total: 6 } },
      recall: { correct: 1, total: 1 },
    })
  })

  it('вызов остаётся под своей датой, хоть наступила полночь', () => {
    const p = answers(startProgress('2026-12-01', false), [true])
    expect(toDayRecord(completeStep(p).progress).date).toBe('2026-12-01')
  })
})
