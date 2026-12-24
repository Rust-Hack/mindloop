import { describe, expect, it } from 'vitest'
import { cleanName, inviteLink, sharePercent, squaresCode, squaresEmoji, summaryLine, unsentDays } from './friends'
import type { DayRecord } from './score'
import { inviteFromParam, parseStartParam } from '../telegram'

const day = (date: string, tasks: DayRecord['tasks']): DayRecord => ({ date, tasks, yesterday: { correct: 1, total: 5 }, memorized: true })

describe('друзья: чистые функции', () => {
  it('квадраты и процент только по трём заданиям, «Вчерашнее» не входит', () => {
    const d = day('2026-12-05', { find: { correct: 6, total: 6 }, blink: { correct: 5, total: 8 }, count: { correct: 2, total: 6 } })
    expect(squaresCode(d)).toBe('gyr')
    expect(squaresEmoji('gyr')).toBe('🟩🟨🟥')
    expect(sharePercent(d)).toBe(65) // 13 из 20
    expect(sharePercent(day('x', {}))).toBeNull()
  })
  it('имя: до 24 знаков, без лишних символов', () => {
    expect(cleanName('  Анна   <b>Мария</b> ')).toBe('Анна bМария/b'.replace('/b', 'b'))
    expect(cleanName('я'.repeat(40))).toHaveLength(24)
    expect(cleanName('😀😀')).toBe('')
  })
  it('ссылка-приглашение несёт код', () => {
    expect(inviteLink('abcdef0123')).toBe('https://t.me/mindloop_brain_bot?startapp=fabcdef0123')
  })
  it('что отправлять: только сегодня и вчера, не отправленное, с результатом', () => {
    const days = { '2026-12-04': day('2026-12-04', { find: { correct: 1, total: 1 } }), '2026-12-05': day('2026-12-05', { find: { correct: 1, total: 1 } }), '2026-12-03': day('2026-12-03', { find: { correct: 1, total: 1 } }) }
    expect(unsentDays(days, ['2026-12-04'], '2026-12-05', '2026-12-04').map((d) => d.date)).toEqual(['2026-12-05'])
  })
  it('история до согласия не уходит: только дни не раньше `since`', () => {
    const one = { find: { correct: 1, total: 1 } }
    const days = { '2026-12-04': day('2026-12-04', one), '2026-12-05': day('2026-12-05', one) }
    expect(unsentDays(days, [], '2026-12-05', '2026-12-04', '2026-12-05').map((d) => d.date)).toEqual(['2026-12-05'])
    expect(unsentDays(days, [], '2026-12-05', '2026-12-04', '2026-12-04')).toHaveLength(2)
  })
  it('строка «сыграли N из M» только на сегодня', () => {
    expect(summaryLine({ day: '2026-12-05', played: 3, total: 5 }, '2026-12-05')).toBe('Сегодня сыграли 3 из 5')
    expect(summaryLine({ day: '2026-12-04', played: 3, total: 5 }, '2026-12-05')).toBe('')
    expect(summaryLine({ day: '2026-12-05', played: 0, total: 0 }, '2026-12-05')).toBe('Пока в списке только ты')
    expect(summaryLine({ day: '2026-12-05', played: 0, total: 2 }, '2026-12-05')).toBe('Сегодня из друзей ещё никто не играл')
    expect(summaryLine({ day: '2026-12-05', played: 1, total: 2 }, '2026-12-05')).toBe('Сегодня сыграл 1 из 2')
  })
})

describe('start_param из ссылки', () => {
  it('берёт из адреса (хеш и запрос) и из initDataUnsafe', () => {
    expect(parseStartParam('#tgWebAppData=x&tgWebAppStartParam=fabcdef0123&tgWebAppVersion=8', '')).toBe('fabcdef0123')
    expect(parseStartParam('', '?tgWebAppStartParam=fabcdef0123')).toBe('fabcdef0123')
    expect(parseStartParam('', '', 'fabcdef0123')).toBe('fabcdef0123')
    expect(parseStartParam('', '?a=1')).toBeNull()
  })
  it('код приглашения: f и 10 знаков 0-9 a-f, остальное — нет', () => {
    expect(inviteFromParam('fabcdef0123')).toBe('abcdef0123')
    for (const bad of ['abcdef0123', 'fABCDEF0123', 'fabc', 'fabcdef01234', 'fzzzzzzzzzz', '', null, undefined]) expect(inviteFromParam(bad)).toBeNull()
  })
})
