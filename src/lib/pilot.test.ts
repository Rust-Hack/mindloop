import { describe, expect, it } from 'vitest'
import { answerPair, askHint, newCapsule, open, opensAt, type Capsule } from './capsule'
import {
  act, both, callDone, callFirst, callStart, callStop, capsuleDone, capsuleMade, capsuleNone, clockBack, counting, dayNo, firstCapsuleText, fitCheck, fitDone, fitDropped, fitStart, fitTaken,
  groups, headLines, isExpired, keepUntil, lastDay, message, newPilot, piggyTime, queueStart, reviewDone, reviewStart, run, settle, viewOf, type Event, type Pilot,
} from './pilot'

const START = '2026-12-21'
const at = (s: string): number => Date.parse(`${s}:00+03:00`)
/** Сделать шаг в момент `when`, как это делает state.ts: сначала границы теста, потом событие. */
function step(p: Pilot, live: Capsule | null, when: string, ev: Event): Pilot {
  const day = when.slice(0, 10)
  const q = settle(p, live, day)
  return counting(q, day) ? ev(q, { day: dayNo(q, day), now: at(when) }) : q
}
const pairs = (n: number) => ['star-blue', 'circle-green', 'square-red', 'star-red', 'circle-blue'].slice(0, n).map((glyph, i) => ({ word: `слово${i}`, glyph }))
const make = (when: string, pt: 1 | 2, n = 3): Capsule => ({ ...newCapsule(when.slice(0, 10), when.slice(0, 10), at(when), pairs(n)), pt })
/** Ответить на всё: true — сам, 'h' — с вариантами верно, 'x' — с вариантами неверно, false — «Не помню». */
function solve(c: Capsule, when: string, answers: (boolean | 'h' | 'x')[]): Capsule {
  return answers.reduce<Capsule>((x, a) => {
    const i = x.answers.length
    const y = typeof a === 'string' ? askHint(x) : x
    return answerPair(y, i, a === true || a === 'h' ? (x.pairs[i]?.glyph ?? null) : null, at(when))
  }, open(c, at(when)))
}

describe('«Итоги теста»: сроки', () => {
  const p = newPilot(START)
  it('14 дней по Минску, потом 7 дней хранения, на 22-й день пора стереть', () => {
    expect([lastDay(p), keepUntil(p)]).toEqual(['2027-01-03', '2027-01-10'])
    expect(counting(p, '2027-01-03')).toBe(true)
    expect(counting(p, '2027-01-04')).toBe(false)
    expect([isExpired(p, '2027-01-10'), isExpired(p, '2027-01-11')]).toEqual([false, true])
  })
  it('на 15-й день числа замирают; часы назад — счёт стоит и сам не портится', () => {
    const a = step(p, null, '2027-01-03T23:59', act)
    expect(a.days[13]).toBe(1)
    const b = step(a, null, '2027-01-04T00:01', act)
    expect(b).toMatchObject({ over: true, days: a.days })
    const later = step(p, null, '2026-12-25T10:00', act)
    expect(clockBack(later, '2026-12-23')).toBe(true)
    expect(step(later, null, '2026-12-23T10:00', act)).toEqual(later)
    expect(step(later, null, '2026-12-25T11:00', act).days).toEqual(later.days)
  })
})

describe('«Итоги теста»: капсулы', () => {
  it('23:58 → 05:57 ещё рано → 05:58 доступна; поздний приход остаётся поздним', () => {
    const c = make('2026-12-21T23:58', 1)
    expect(opensAt(c)).toBe(at('2026-12-22T05:58'))
    const p = step(newPilot(START), null, '2026-12-21T23:58', capsuleMade(c, null))
    expect(viewOf(p, c, at('2026-12-22T05:57')).caps).toMatchObject({ made: 1, due: 0, opened: 0 })
    expect(firstCapsuleText(viewOf(p, c, at('2026-12-22T05:57')), 2)).toBe('ещё рано открывать')
    expect(viewOf(p, c, at('2026-12-22T05:58')).caps).toMatchObject({ due: 1, opened: 0 })
    expect(firstCapsuleText(viewOf(p, c, at('2026-12-22T05:58')), 2)).toBe('пока не открыта')
    expect(firstCapsuleText(viewOf(p, c, at('2026-12-24T09:00')), 4)).toBe('не открыта')
    const late = solve(c, '2026-12-24T10:00', [true, true, true])
    const q = step(p, c, '2026-12-24T10:00', capsuleDone(late))
    expect(q.caps).toMatchObject({ due: 1, opened: 1, nextDay: 0, done: 1, built: 3 })
    expect(firstCapsuleText(q, 4)).toBe('открыта и закончена позже')
  })

  it('открыл на второй день, закончил на третий: раннее открытие, позднее завершение, один день недели', () => {
    const c = make('2026-12-21T12:00', 1)
    const p = step(newPilot(START), null, '2026-12-21T12:00', capsuleMade(c, null))
    const half = solve(c, '2026-12-22T09:00', [true, false])
    const done = answerPair(half, 2, 'square-red', at('2026-12-23T09:00'))
    const q = step(p, half, '2026-12-23T09:00', capsuleDone(done))
    expect(q.caps).toMatchObject({ opened: 1, nextDay: 1, done: 1, built: 2, missed: 1 })
    expect(q.week).toEqual([3])
    expect(firstCapsuleText(q, 3)).toBe('открыта на следующий день, закончена позже')
  })

  it('две капсулы на 3 и 5 пар: исходы и запросы вариантов — разные числа', () => {
    const a = make('2026-12-21T12:00', 1)
    let p = step(newPilot(START), null, '2026-12-21T12:00', capsuleMade(a, null))
    const aDone = solve(a, '2026-12-22T09:00', [true, 'h', false])
    p = step(p, a, '2026-12-22T09:00', capsuleDone(aDone))
    const b = make('2026-12-22T12:00', 2, 5)
    p = step(p, null, '2026-12-22T12:00', capsuleMade(b, null))
    p = step(p, b, '2026-12-23T09:00', capsuleDone(solve(b, '2026-12-23T09:00', [true, true, true, 'h', 'x'])))
    expect(p.caps).toMatchObject({ made: 2, due: 2, done: 2, built: 4, hinted: 2, missed: 2, asked: 3 })
    const text = message(p, 3)
    expect(text).toContain('Из 8 пар · без подсказки 4, с вариантами 2, не получилось 2')
    expect(text).toContain('Варианты понадобились в 3 парах')
    expect(text).not.toMatch(/прогноз|ожидал/i)
  })

  it('замена капсулы: до срока — не считается доступной, после срока — остаётся в знаменателе; первая не подменяется', () => {
    const c = make('2026-12-21T12:00', 1)
    const p = step(newPilot(START), null, '2026-12-21T12:00', capsuleMade(c, null))
    const early = step(p, c, '2026-12-21T20:00', capsuleMade(make('2026-12-21T20:00', 2), c))
    expect(early.caps).toMatchObject({ made: 2, due: 0 })
    expect(firstCapsuleText(early, 1)).toBe('заменена до того, как стала доступна')
    const late = step(p, c, '2026-12-22T20:00', capsuleMade(make('2026-12-22T20:00', 2), c))
    expect(late.caps).toMatchObject({ made: 2, due: 1, opened: 0 })
    expect(firstCapsuleText(late, 2)).toBe('была доступна, заменена')
  })

  it('граница недели: открыл в день 7, закончил в день 8 — первая неделя без завершений; капсула 14-го дня — за сроком', () => {
    const c = make('2026-12-26T12:00', 1)
    const p = step(newPilot(START), null, '2026-12-26T12:00', capsuleMade(c, null))
    const half = solve(c, '2026-12-27T22:00', [true, true])
    const q = step(p, half, '2026-12-28T00:10', capsuleDone(answerPair(half, 2, null, at('2026-12-28T00:10'))))
    expect(q.week).toEqual([])
    expect(q.caps.done).toBe(1)
    const last = make('2027-01-03T12:00', 1)
    const z = step(newPilot(START), null, '2027-01-03T12:00', capsuleMade(last, null))
    const end = settle(z, solve(last, '2027-01-04T10:00', [true, true, true]), '2027-01-04')
    expect(end.caps).toMatchObject({ made: 1, due: 0, opened: 0, done: 0 })
    expect(firstCapsuleText(end, 14)).toBe('срок за пределами теста')
    expect(message(end, 14)).not.toContain('На следующий день открыто')
  })

  it('капсулы без метки (собраны до согласия) не считаются', () => {
    const { pt: _pt, ...old } = make('2026-12-20T12:00', 1)
    void _pt
    const p = newPilot(START)
    expect(viewOf(p, solve(old, '2026-12-21T12:00', [true, true, true]), at('2026-12-21T13:00'))).toEqual(p)
  })
})

describe('«Итоги теста»: сообщение', () => {
  /** Тот же случай, что в образце плана (раздел 3.4), собранный настоящими событиями. */
  function sample(): Pilot {
    const list: { when: string; ev: Event; live: Capsule | null }[] = []
    const go = (when: string, ev: Event, live: Capsule | null = null) => { list.push({ when, ev, live }) }
    const cap = (made: string, pt: 1 | 2, done: string | null, answers: (boolean | 'h' | 'x')[]) => {
      const c = make(made, pt)
      go(made, both(act, capsuleMade(c, null)))
      if (done) go(done, both(act, capsuleDone(solve(c, done, answers))), c)
      return c
    }
    for (const d of ['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-26', '2026-12-28', '2026-12-30']) go(`${d}T09:00`, both(callStart, callFirst, act))
    go('2026-12-21T09:05', both(callStop('blink'), callStop('done')))
    for (const d of ['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-26', '2026-12-28']) go(`${d}T09:10`, callDone)
    cap('2026-12-21T09:06', 1, '2026-12-22T10:00', [true, true, 'h'])
    cap('2026-12-22T10:30', 2, '2026-12-23T10:00', [true, true, 'h'])
    cap('2026-12-23T10:30', 2, '2026-12-24T10:00', [true, 'h', false])
    cap('2026-12-24T10:30', 2, '2026-12-28T10:00', [true, true, 'x'])
    // пятую открыл на следующий день, но не закончил, а на 10-й день заменил шестой: её срок — уже после последней игры
    const five = make('2026-12-28T10:30', 2)
    go('2026-12-28T10:30', capsuleMade(five, null))
    const opened = solve(five, '2026-12-29T10:00', [true])
    go('2026-12-29T10:00', act, opened)
    go('2027-01-03T10:00', capsuleMade(make('2027-01-03T10:00', 2), opened), opened)
    go('2026-12-30T10:00', act)
    go('2027-01-03T10:05', both(fitStart, fitDone, fitStart, fitDone, fitTaken(2), fitCheck(9, 10), fitCheck(10, 10)))
    go('2027-01-03T10:06', both(run('short', 'started'), run('short', 'done'), run('short', 'started'), run('short', 'done'), run('short', 'started'), run('short', 'early'), run('full', 'started'), run('full', 'done')))
    go('2027-01-03T10:07', both(reviewStart, reviewDone, reviewStart, piggyTime(130_000, true), piggyTime(100_000, true), piggyTime(160_000, true), queueStart(5), queueStart(5)))
    // события — по порядку времени, как в жизни
    const p = list.sort((a, b) => a.when.localeCompare(b.when)).reduce((x, e) => step(x, e.live, e.when, e.ev), newPilot(START))
    return settle({ ...p, days: [1, 1, 1, 1, 0, 1, 0, 1, 1, 1, 0, 0, 0, 0] }, null, '2027-01-04')
  }

  it('совпадает с образцом из плана строка в строку', () => {
    expect(message(sample(), 14, { self: 'без напоминания', feel: 'в самый раз', again: 'капсулу', duo: 'два раза или больше' })).toBe(`Mindloop · Итог за 14 дней
Игра · 8/14 дней · по неделям 5 и 3 · день 2 да
Вызовы · начато 7, с ответами 7, закончено 6
Первый вызов · до конца
Первая капсула · открыта и закончена на следующий день, без напоминания
Первая капсула была доступна к концу дня 5 · да
Капсулы · создано 6, срок наступил у 5, открыто 5, закончено 4
На следующий день открыто 4 из 5 доступных
Капсулы закончены в 3 разных дня первой недели
Из 12 пар · без подсказки 7, с вариантами 3, не получилось 2
Варианты понадобились в 4 парах
Подбор · начато 2 задания, закончено 2, принято 2
Проверено в игре 2 · 80–90% в 1, все верно в 1
По ощущениям · в самый раз
Тренировки · короткие 2 из 3, полные 1 из 1, закончено раньше 1
Разборы · закончено 1 из 2
Копилка · 3 занятия, в среднем 2 мин 10 с
За лимитом · максимум 5 карточек, в 1 день
Хотелось повторить · капсулу
С одним другом · два раза или больше`)
  })

  it('три строки первого экрана — как в плане', () => {
    expect(headLines(sample(), 14)).toEqual(['Дней с игрой: 8 из 14', 'Первый вызов прошёл до конца', 'Первая капсула: открыта и закончена на следующий день'])
  })

  it('пустой тест: понятные слова вместо нулей и делений на ноль', () => {
    const text = message(newPilot(START), 1)
    expect(text.split('\n')).toEqual(['Mindloop · Промежуточный итог · идёт день 1 из 14', 'Игра · 0/1 дня · по неделям 0 и 0', 'Вызовы · ещё не было', 'Первая капсула · её ещё не было', 'Первая капсула была доступна к концу дня 5 · пока неизвестно', 'Подбора ещё не было', 'Тренировок ещё не было', 'Занятий в Копилке не было'])
    expect(headLines(newPilot(START), 1)[0]).toBe('Пока нет игровых ответов. Можно просто продолжить играть')
  })

  it('брошенный вызов, ждущая проба и неполные данные названы как есть', () => {
    const p = { ...step(newPilot(START), null, '2026-12-21T09:00', both(callStart, callFirst, callStop('blink'), fitStart, fitDone, fitTaken(2), fitDropped(1), capsuleNone)), gap: true as const }
    const text = message(p, 1)
    for (const l of ['Неполные данные: телефон сохранил не всё', 'Первый вызов · остановка на вспышках', 'Ждут проверки в игре · 1', 'Отменено до проверки · 1', 'Выбор «Сегодня без капсулы» · 1 раз']) expect(text).toContain(l)
    expect(groups(p, 1).map((g) => g.id)).toEqual(['calls', 'capsules', 'train', 'piggy'])
  })

  it('доли первого обычного решения — до округления', () => {
    const c = (a: number, b: number) => fitCheck(a, b)(newPilot(START), { day: 1, now: 0 }).fit
    expect(c(11, 14)).toMatchObject({ low: 1, mid: 0 }) // 78,6%
    expect(c(8, 10)).toMatchObject({ mid: 1 })
    expect(c(9, 10)).toMatchObject({ mid: 1, high: 0 })
    expect(c(13, 14)).toMatchObject({ high: 1 })
    expect(c(14, 14)).toMatchObject({ all: 1, high: 0 })
  })

  it('остаток Копилки за день — наибольший, а не сумма', () => {
    const p = step(step(newPilot(START), null, '2026-12-21T09:00', queueStart(5)), null, '2026-12-21T19:00', queueStart(5))
    expect(p.later.filter(Boolean)).toEqual([5])
  })
})
