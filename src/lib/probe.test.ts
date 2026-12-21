import { describe, expect, it } from 'vitest'
import { BACK_MAX_ERRORS, STOP_COUNT, STOP_GO_SHARE, STOP_PAIRS, RULE_TARGETS, backResult, backStart, backStep, changeFor, genBackSeq, genRule, genStop, headline, lines, scoreBoard, scoreRule, scoreStop, stopPrompt } from './probe'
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
  })
  it('снижение названо снижением, а не «без изменений»', () => {
    expect(headline(lines(rec(90, 500, 80, 20, 5), rec(80, 500, 70, 20, 4)))).toBe('Все показатели ниже')
    expect(headline(lines(rec(90, 500, 80, 20, 5), rec(80, 500, 80, 20, 4)))).toBe('Два показателя ниже, один без изменений')
    expect(headline(lines(rec(80, 500, 70, 20, 4), rec(90, 500, 80, 20, 5)))).toBe('Все показатели выше')
  })
  it('быстрее, но с ошибками — названы обе величины', () => {
    const a = rec(90, 500, 80, 20, 5)
    const b = rec(80, 400, 80, 20, 5)
    expect(changeFor('stop', a, b)).toBe('mixed')
    expect(lines(a, b).find((l) => l.task === 'stop')?.text).toBe('точность ниже, быстрее')
    expect(headline(lines(a, b))).toBe('Два показателя без изменений, один — скорость и точность разошлись')
  })
  it('подпись «Стоп-сигнала» берётся из пары замера и называет форму, а не только цвет', () => {
    expect(STOP_PAIRS.map(stopPrompt)).toEqual([
      'Зелёный круг — жми, красный квадрат — нет',
      'Зелёная звезда — жми, красный ромб — нет',
      'Зелёный шестиугольник — жми, красный треугольник — нет',
    ])
    for (const p of STOP_PAIRS) expect(p.go.split('-')[0]).not.toBe(p.stop.split('-')[0])
  })
  it('рост в одном и падение в другом — смешанный итог', () => {
    const ls = lines(rec(90, 500, 80, 20, 5), rec(96, 500, 80, 20, 4))
    expect(changeFor('stop', rec(90, 500, 80, 20, 5), rec(96, 500, 80, 20, 4))).toBe('up')
    expect(ls.find((l) => l.task === 'back')?.change).toBe('down')
    expect(headline(ls)).toBe('Один показатель выше, один ниже, один без изменений')
  })
  it('первая точка — без сравнения', () => {
    expect(headline([])).toContain('первая точка')
  })
})
