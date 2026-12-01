import { useMemo } from 'react'
import { CONFIG } from '../config'
import { shortDate, plural } from '../lib/dates'
import { probePoints, trainStats } from '../lib/pathStats'
import { PROBE_NOTE, PROBE_PLAN, headline, lines } from '../lib/probe'
import { TASKS, dayShare, streakInfo } from '../lib/score'
import { seriesPoints, type Pick } from '../lib/series'
import { POOL, TITLE } from '../lib/tasks'
import { SET_SIZE, boxCounts, learnedCount } from '../lib/piggy'
import { getSave, today } from '../state'
import { Chart } from '../ui/Chart'
import { learnedLine } from './cards-text'

const SERIES: { title: string; pick: Pick }[] = [
  ...TASKS.map((t) => ({ title: t.title, pick: ((d) => d.tasks[t.id]) as Pick })),
  { title: 'Вчерашнее', pick: (d) => d.yesterday },
]

export function Path({ onBack }: { onBack: () => void }) {
  const save = getSave()
  const days = useMemo(() => Object.values(save.days), [save.days])
  const info = streakInfo(Object.keys(save.days), today())
  const best = days.map((d) => ({ d, s: dayShare(d) })).filter((x) => x.s !== null).sort((a, b) => (b.s as number) - (a.s as number) || (a.d.date < b.d.date ? 1 : -1))[0]
  const stats = trainStats(save.training.blocks, save.training.levels, POOL)
  const probes = save.probes
  const last = probes[probes.length - 1]
  const prev = probes[probes.length - 2]
  const ls = last && prev ? lines(prev, last) : []

  return (
    <main className="screen path">
      <header className="bar"><button className="link" onClick={onBack}>Назад</button><span className="bar-label">Мой путь</span></header>

      <section className="path-block" data-testid="path-better" aria-labelledby="better-title">
        <h2 id="better-title">Стал лучше в игре</h2>
        <p className="lead small">Доля верных ответов и уровни по заданиям игры (от 0 до 100%, чем выше линия, тем лучше). Это рост в самих заданиях, не в жизни. Дни разной сложности: в выходные задания труднее.</p>
        {stats.length > 0 && (
          <div className="chart-card" data-testid="train-levels">
            <h3 className="sub">Тренировка: уровни заданий</h3>
            <ul className="rows">
              {stats.map((s) => (
                <li key={s.task}>
                  <b>{TITLE[s.task]}</b>
                  <span>уровень {s.first === s.now ? s.now : `${s.first} → ${s.now}`} из 20 · в последний раз верных {s.lastShare}%</span>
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
              <div><span className="hint">Лучший день (три задания)</span><b>{best ? `${shortDate(best.d.date)} · ${Math.round((best.s as number) * 100)}%` : '—'}</b></div>
              <div><span className="hint">Серия сейчас</span><b>{info.current} {plural(info.current, 'день', 'дня', 'дней')}</b></div>
              <div><span className="hint">Лучшая серия</span><b>{info.best} {plural(info.best, 'день', 'дня', 'дней')}</b></div>
            </div>
            {SERIES.map((s) => {
              const { points, weekly } = seriesPoints(days, s.pick)
              return (
                <section key={s.title} className="chart-card">
                  <h3>{s.title} <span className="hint">{weekly ? 'по неделям' : 'по дням'}</span></h3>
                  {points.length === 0 ? <p className="hint">Пока нет ответов.</p>
                    : points.length < 4 ? <ul className="chips">{points.map((p) => <li key={p.label}>{p.label}: <b>{Math.round(p.value)}%</b></li>)}</ul>
                    : <Chart points={points} title={`Стал лучше в игре: ${s.title}`} />}
                </section>
              )
            })}
            {days.length < 3 && <p className="hint">Сыграно мало дней, график пока ничего не говорит. Посмотрим через неделю.</p>}
          </>
        )}
      </section>

      <section className="path-block" data-testid="path-piggy" aria-labelledby="piggy-path-title">
        <h2 id="piggy-path-title">Копилка</h2>
        {save.cards.length === 0 ? (
          <p className="hint">Карточек пока нет. Открой «Копилку» на главном экране и выбери набор.</p>
        ) : (
          <>
            <p className="lead small" data-testid="path-learned">{learnedLine(learnedCount(save.cards, 'words'), learnedCount(save.cards, 'countries'))}</p>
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
              <p className="hint small">Коробка — через сколько дней карточка вернётся. Из слов открыто {save.cards.filter((c) => c.set === 'words').length} из {SET_SIZE.words}, из стран {save.cards.filter((c) => c.set === 'countries').length} из {SET_SIZE.countries}. «Выучено» — карточка в последней коробке: её вспомнили после перерыва в две недели. Это про карточки в игре, не про жизнь.</p>
            </div>
          </>
        )}
      </section>

      <section className="path-block" data-testid="path-probe" aria-labelledby="probe-title">
        <h2 id="probe-title">Контрольный замер</h2>
        <p className="lead small">{PROBE_NOTE} Раз в 4 недели, ты против себя: без норм и без сравнения с возрастом.</p>
        {probes.length === 0 ? (
          <p className="hint">Замеров ещё не было. Первый станет нулевой точкой: он предлагается в карточке «Тренировка».</p>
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
    </main>
  )
}
