import { useMemo, useState } from 'react'
import { CONFIG } from '../config'
import { shortDate, plural } from '../lib/dates'
import { gapText } from '../lib/capsule'
import { probePoints, trainStats } from '../lib/pathStats'
import { PROBE_NOTE, PROBE_PLAN, headline, lines } from '../lib/probe'
import { TASKS, dayShare, dayTotal, streakInfo } from '../lib/score'
import { lastValue, sameLevel, sameRulesDays, sameLevelText, seriesPoints, type Pick } from '../lib/series'
import { POOL, TITLE } from '../lib/tasks'
import type { Miss } from '../lib/misses'
import { SET_SIZE, boxCounts, learnedCount, recalledCount, stageCounts } from '../lib/piggy'
import { weekSummary } from '../lib/week'
import { getSave, today } from '../state'
import { Chart } from '../ui/Chart'
import { WeekDots } from '../ui/WeekDots'
import { cardsPhrase, recalledLine } from './cards-text'
import { Head } from '../ui/Head'
import { More } from '../ui/More'

const SERIES: { title: string; pick: Pick; blink?: boolean }[] = [
  ...TASKS.map((t) => ({ title: t.title, blink: t.id === 'blink', pick: ((d) => d.tasks[t.id]) as Pick })),
]
/** Пары прошлой версии (пять, выбор из вариантов): с капсулой не складываем. */
const OLD_PAIRS: { title: string; pick: Pick; blink?: boolean } = { title: 'Вчерашнее (прошлая версия)', pick: (d) => d.yesterday }

export function Path({ onBack, onReview }: { onBack: () => void; onReview: (m: Miss) => void }) {
  const save = getSave()
  const [open, setOpen] = useState(false)
  const days = useMemo(() => Object.values(save.days), [save.days])
  const info = streakInfo(Object.keys(save.days), today(), save.shields)
  const mine = sameRulesDays(days)
  const total = seriesPoints(mine, dayTotal)
  const best = mine.map((d) => ({ d, s: dayShare(d) })).filter((x) => x.s !== null).sort((a, b) => (b.s as number) - (a.s as number) || (a.d.date < b.d.date ? 1 : -1))[0]
  const stats = trainStats(save.training.blocks, save.training.levels, POOL)
  const week = weekSummary(save.days, save.capsules, save.misses, today())
  const probes = save.probes
  const last = probes[probes.length - 1]
  const prev = probes[probes.length - 2]
  const ls = last && prev ? lines(prev, last) : []

  return (
    <main className="screen path">
      <Head label="Мой путь" onBack={onBack} />

      <section className="path-block scene-card" data-testid="path-week" aria-labelledby="week-title">
        <h2 id="week-title">За семь дней</h2>
        <WeekDots today={today()} played={new Set(Object.keys(save.days))} shields={save.shields} />
        <p className="lead small">{week.lines.join(' ')}</p>
        {total.points.length >= 4 && (
          <div className="chart-card" data-testid="path-total">
            <h3>Верные ответы <span className="hint">{total.weekly ? 'по неделям' : 'по дням'}</span> <b className="last">{lastValue(total.points)}</b></h3>
            <Chart points={total.points} title="Верных ответов в вызове" />
          </div>
        )}
        {mine.length < days.length && total.points.length >= 4 && <p className="hint" data-testid="path-rules">«Где мигнуло» стало труднее, поэтому прежние дни в этот график не входят.</p>}
        {week.late && <button className="btn secondary" data-testid="review-start" onClick={() => onReview(week.late as Miss)}>Счёт без таймера</button>}
      </section>

      <More open={open} onToggle={() => setOpen(!open)} label="По заданиям, капсулам и Копилке" less="Свернуть подробности" testId="path-more" />
      {open && <>

      <section className="path-block" data-testid="path-better" aria-labelledby="better-title">
        <h2 id="better-title">Мои результаты</h2>
        <p className="lead small">Чем выше линия, тем больше верных ответов. Это про сами задания, не про жизнь. В выходные труднее, поэтому под графиком — дни одинаковой сложности.</p>
        {stats.length > 0 && (
          <div className="chart-card" data-testid="train-levels">
            <h3 className="sub">Тренировка: уровни заданий</h3>
            <ul className="rows">
              {stats.map((s) => (
                <li key={s.task}>
                  <b>{TITLE[s.task]}</b>
                  <span>{save.training.trials[s.task] ? `сохранённый уровень ${s.now} · на пробу ${save.training.trials[s.task]?.q}` : `уровень ${s.first === s.now ? s.now : `${s.first} → ${s.now}`} из 20${s.fit ? ', старт по подбору' : ''}`} · в последний раз верных {s.lastShare}%</span>
                </li>
              ))}
            </ul>
          </div>
        )}
        {days.length === 0 ? (
          <p className="hint">Вызов дня ещё не сыгран: после первого здесь появятся графики.</p>
        ) : (
          <>
            <div className="facts">
              <div><span className="hint">Лучший день{best && `, ${shortDate(best.d.date)}`}</span><b>{best ? `${Math.round((best.s as number) * 100)}%` : '—'}</b></div>
              <div><span className="hint">Серия сейчас</span><b>{info.current} {plural(info.current, 'день', 'дня', 'дней')}</b></div>
              <div><span className="hint">Лучшая серия</span><b>{info.best} {plural(info.best, 'день', 'дня', 'дней')}</b></div>
            </div>
            {(days.some((d) => d.yesterday) ? [...SERIES, OLD_PAIRS] : SERIES).map((s) => {
              const { points, weekly } = seriesPoints(s.blink ? mine : days, s.pick)
              const same = sameLevel(days, s.pick, undefined, s.blink)
              return (
                <section key={s.title} className="chart-card">
                  <h3>{s.title} <span className="hint">{weekly ? 'по неделям' : 'по дням'}</span>{points.length >= 4 && <> <b className="last">{lastValue(points)}</b></>}</h3>
                  {points.length === 0 ? <p className="hint">Пока нет ответов.</p>
                    : points.length < 4 ? <ul className="chips">{points.map((p) => <li key={p.label}>{p.label}: <b>{Math.round(p.value)}%</b></li>)}</ul>
                    : <Chart points={points} title={`Мои результаты: ${s.title}`} />}
                  {same && <p className="hint" data-testid="same-level">{sameLevelText(same).replace(/ — /g, '\u00a0—\u00a0').replace(/ из /g, '\u00a0из\u00a0')}</p>}
                </section>
              )
            })}
            {days.length < 3 && <p className="hint">Сыграно мало дней, график пока ничего не говорит. Посмотрим через неделю.</p>}
          </>
        )}
      </section>

      {save.capsules.length > 0 && (
        <section className="path-block" data-testid="path-capsules" aria-labelledby="capsules-title">
          <h2 id="capsules-title">Капсулы</h2>
          <p className="lead small">Сколько значков собрано без подсказки в другой день. Показываю последние восемь.</p>
          <ul className="rows">
            {save.capsules.slice(-8).reverse().map((c, k) => (
              <li key={`${c.day}-${k}`}>
                <b>{shortDate(c.openedOn || c.day)} · собрано {c.built} из {c.size}</b>
                <span>перерыв {gapText(c.hours * 3_600_000)}{c.hinted ? ` · с подсказкой ${c.hinted}` : ''}{c.forecast === null ? '' : ` · прогноз ${c.forecast}`}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="path-block" data-testid="path-piggy" aria-labelledby="piggy-path-title">
        <h2 id="piggy-path-title">Копилка</h2>
        {save.cards.length === 0 ? (
          <p className="hint">Карточек пока нет. Открой «Копилку» на главном экране и выбери набор.</p>
        ) : (
          <>
            <p className="lead small" data-testid="path-met">{cardsPhrase(save.cards.length)}</p>
            <p data-testid="path-recalled">{recalledLine(recalledCount(save.cards, 'words'), recalledCount(save.cards, 'countries'))}</p>
            <div className="chart-card">
              <h3>Как они вспоминались</h3>
              <ul className="stage-rows" data-testid="path-stages">
                {stageCounts(save.cards).map((x) => <li key={x.title}><span>{x.title}</span><b>{x.n}</b></li>)}
              </ul>
              <p className="hint small">«Без подсказки» — по твоей оценке: игра этого не видит.</p>
            </div>
            <div className="chart-card">
              <h3>Где лежат карточки</h3>
              <ul className="bars" data-testid="path-boxes">
                {boxCounts(save.cards).map((n, k) => (
                  <li key={k}>
                    <span>{CONFIG.piggy.intervals[k]} дн.</span>
                    <span className="bar" aria-hidden="true"><i style={{ width: `${Math.round((n / Math.max(1, save.cards.length)) * 100)}%` }} /></span>
                    <b>{n}</b>
                  </li>
                ))}
              </ul>
              <p className="hint small">Ступень — через сколько дней карточка вернётся. Из слов открыто {save.cards.filter((c) => c.set === 'words').length} из {SET_SIZE.words}, из стран {save.cards.filter((c) => c.set === 'countries').length} из {SET_SIZE.countries}. На пятой ступени: {learnedCount(save.cards)}. Такие обычно возвращаются через 30 дней, а после догадки — раньше.</p>
            </div>
          </>
        )}
      </section>

      <section className="path-block" data-testid="path-probe" aria-labelledby="probe-title">
        <h2 id="probe-title">Контрольный замер</h2>
        <p className="lead small">{PROBE_NOTE} Раз в 4 недели, ты против себя: без норм и без сравнения с возрастом.</p>
        {probes.length === 0 ? (
          <p className="hint">Замеров ещё не было. Первый станет нулевой точкой: он предлагается на главном экране.</p>
        ) : (
          <>
            <p className="verdict" data-testid="path-verdict">{headline(ls)}</p>
            {PROBE_PLAN.map((task) => {
              const pts = probePoints(probes, task)
              if (pts.length === 0) return null
              const max = task === 'back' ? Math.max(12, ...pts.map((p) => p.value)) : 100
              return (
                <section key={task} className="chart-card">
                  <h3>{TITLE[task]}</h3>
                  <ul className="bars">
                    {pts.map((p) => (
                      <li key={p.date}>
                        <span>{shortDate(p.date)}</span>
                        <span className="bar" aria-hidden="true"><i style={{ width: `${Math.round((p.value / max) * 100)}%` }} /></span>
                        <b>{p.text}</b>
                      </li>
                    ))}
                  </ul>
                </section>
              )
            })}
          </>
        )}
      </section>
      </>}
    </main>
  )
}
