import { describe, expect, it } from 'vitest'
import { BACK_MAX_ERRORS, STOP_COUNT, STOP_GO_SHARE, STOP_PAIRS, RULE_TARGETS, backResult, backStart, backStep, changeFor, genBackSeq, genRule, genStop, headline, lines, scoreBoard, scoreRule, scoreStop } from './probe'
import type { ProbeRecord } from './trainTypes'

describe('контрольный замер: условия фиксированы, наборы разные', () => {
  it('«Стоп-сигнал»: доля «жми» и число стимулов те же, порядок и значки разные', () => {
    const a = genStop(0)
    const b = genStop(1)
    expect(a.seq).toHaveLength(STOP_COUNT)
    expect(a.seq.filter(Boolean).length).toBe(Math.round(STOP_COUNT * STOP_GO_SHARE))
    expect(b.seq.filter(Boolean).length).toBe(a.seq.filter(Boolean).length)
    expect(a.seq).not.toEqual(b.seq)
    expect(a.pair).not.toEqual(b.pair)
    expect(genStop(0)).toEqual(a)
    expect(STOP_PAIRS.every((p) => p.go.endsWith('green') && p.stop.endsWith('red'))).toBe(true)
  })
  it('«Найди по правилу»: 24 значка, нужных 4–6, правило и набор меняются между замерами', () => {
    const a = genRule(0)
    const b = genRule(1)
    expect(a.target).toBe(RULE_TARGETS[0])
    expect(a.target).not.toBe(b.target)
    for (const bd of a.boards) {
      expect(bd.cells).toHaveLength(24)
      expect(bd.targets.length).toBeGreaterThanOrEqual(4)
      expect(bd.targets.length).toBeLessThanOrEqual(6)
      expect(bd.cells.filter((c) => c === a.target).length).toBe(bd.targets.length)
    }
    expect(a.boards[0]!.cells).not.toEqual(b.boards[0]!.cells)
  })
  it('«Числа назад»: старт 3, ряды разные между замерами, без одинаковых цифр подряд', () => {
    expect(genBackSeq(0, 0, 3)).toHaveLength(3)
    expect(genBackSeq(0, 0, 5)).not.toEqual(genBackSeq(1, 0, 5))
    const s = genBackSeq(2, 4, 9)
    for (let i = 1; i < s.length; i++) expect(s[i]).not.toBe(s[i - 1])
  })
  it('замер без подстройки: правила не зависят от результата прошлого замера', () => {
    // genStop/genRule/genBackSeq принимают только номер замера; уровня и истории результатов у них нет
    expect(genStop.length).toBeLessThanOrEqual(2)
    expect(genRule.length).toBeLessThanOrEqual(2)
    expect(genBackSeq.length).toBe(3)
  })
})

describe('счёт замера', () => {
  it('«Стоп-сигнал»: верные ответы и среднее время', () => {
    const r = scoreStop([
      { go: true, tapped: true, rt: 400 }, { go: true, tapped: true, rt: 500 }, { go: true, tapped: false },
      { go: false, tapped: false }, { go: false, tapped: true },
    ])
    expect(r).toMatchObject({ hits: 2, misses: 1, falseAlarms: 1, total: 5, rt: 450, acc: 60 })
  })
  it('«Найди по правилу»: лишние нажатия вычитаются', () => {
    const board = { cells: [], targets: [1, 2, 3, 4] }
    const o1 = scoreBoard(board, [1, 2, 3, 9], 20_000)
    expect(o1).toMatchObject({ hits: 3, falsePicks: 1, missed: 1 })
    const r = scoreRule([o1, scoreBoard(board, [1, 2, 3, 4], 10_000)])
    expect(r.acc).toBe(Math.round(((3 - 1 + 4) / 8) * 100))
    expect(r.secs).toBe(15)
  })
  it('«Числа назад»: растёт, пока не ошибся дважды; результат — лучшая длина', () => {
    let s = backStart()
    for (const ok of [true, true, false, true, false]) s = backStep(s, ok)
    expect(s.over).toBe(true)
    expect(s.errors).toBe(BACK_MAX_ERRORS)
    expect(backResult(s)).toEqual({ span: 5, tries: 5 })
    expect(backStep(backStart(), false).over).toBe(false)
  })
})

describe('сравнение с прошлым замером', () => {
  const rec = (acc: number, rt: number, ra: number, secs: number, span: number): ProbeRecord => ({
    date: 'x', index: 0,
    stop: { acc, rt, hits: 0, misses: 0, falseAlarms: 0, total: 70 },
    rulefind: { acc: ra, secs, hits: 0, falsePicks: 0, missed: 0, targets: 25, boards: 5 },
    back: { span, tries: 6 },
  })
  it('если ничего не выросло — «Пока без изменений»', () => {
    const ls = lines(rec(90, 500, 80, 20, 5), rec(90, 505, 80, 20, 5))
    expect(ls.every((l) => l.change === 'same')).toBe(true)
    expect(headline(ls)).toBe('Пока без изменений')
    expect(headline(lines(rec(90, 500, 80, 20, 5), rec(85, 520, 70, 22, 4)))).toBe('Пока без изменений')
  })
  it('рост хотя бы в одном — это видно; падение тоже честно названо', () => {
    const ls = lines(rec(90, 500, 80, 20, 5), rec(96, 500, 80, 20, 4))
    expect(changeFor('stop', rec(90, 500, 80, 20, 5), rec(96, 500, 80, 20, 4))).toBe('up')
    expect(ls.find((l) => l.task === 'back')?.change).toBe('down')
    expect(headline(ls)).toBe('Кое-что выросло')
  })
  it('первая точка — без сравнения', () => {
    expect(headline([])).toContain('первая точка')
  })
})
