import { expect, it } from 'vitest'
import { remindState } from './remind'

it('напоминания: что узнаёт сервер', () => {
  const c = { madeOn: '2026-12-22', answers: [], hintNow: false }
  expect(remindState([], null)).toEqual({ played: null, streak: 0, capsule: null })
  expect(remindState(['2026-12-22', '2026-12-19', '2026-12-21'], c)).toEqual({ played: '2026-12-22', streak: 2, capsule: '2026-12-22' })
  expect(remindState(['2026-12-22'], { ...c, openedAt: 1 }).capsule).toBeNull()
})
