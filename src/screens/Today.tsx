import { CONFIG } from '../config'
import { difficultyLabel } from '../lib/difficulty'
import { longDate, weekdayName } from '../lib/dates'
import { streakText } from '../lib/score'
import { storageWorks } from '../storage'
import { Mascot } from '../Mascot'
import { getProgress, getSave, getStreak, patch, TEST, today, yesterdayRecord } from '../state'
import { setSoundEnabled } from '../sound'
import { Glyph } from '../ui/Glyph'
import { WeekDots } from '../ui/WeekDots'
import { PiggyCard } from './PiggyCard'
import { Summary } from './Summary'
import { TrainCard } from './TrainCard'

export type Route = 'today' | 'challenge' | 'path' | 'about' | 'training' | 'probe' | 'piggy'

/** Миниатюры заданий на плитках: по ним сразу видно, что это за задание. */
const TILES = [
  { title: 'Найди на месте', mini: (
    <div className="mini-grid" aria-hidden="true"><i /><i><Glyph id="circle-blue" size={22} /></i><i /><i /><i /><i><Glyph id="star-orange" size={22} /></i></div>
  ) },
  { title: 'Где мигнуло', mini: (
    <svg width="64" height="40" viewBox="0 0 64 40" aria-hidden="true"><circle cx="32" cy="20" r="3" fill="var(--text)" /><circle cx="9" cy="20" r="7" fill="var(--accent)" /><circle cx="55" cy="20" r="7" fill="none" stroke="var(--hint)" strokeWidth="2" /></svg>
  ) },
  { title: 'Счёт на лету', mini: <div className="mini-sum" aria-hidden="true">7 + 5</div> },
  { title: 'Вчерашнее', mini: <div className="mini-sum small" aria-hidden="true">мост <Glyph id="square-green" size={24} /></div> },
]

export function Today({ go }: { go: (r: Route, date?: string) => void }) {
  const save = getSave()
  const date = today()
  const done = save.days[date]
  const streak = getStreak()
  const progress = getProgress()
  const waits = yesterdayRecord(date)?.memorized === true && !done
  const unfinishedOld = progress && progress.date !== date ? progress : null
  const resumeDate = progress ? progress.date : date
  const played = new Set(Object.keys(save.days))
  const toggleSound = () => { setSoundEnabled(!save.soundOn); patch({ soundOn: !save.soundOn }) }
  const storageOff = !TEST && !storageWorks()

  return (
    <main className="screen today">
      <header className="top">
        <Mascot pose="hero" size={56} className="top-hero" />
        <div className="top-text">
          <h1>Mindloop</h1>
          <p className="hint">3 задания и «Вчерашнее», около 4 минут</p>
        </div>
        <button className="icon-btn" onClick={toggleSound} aria-pressed={save.soundOn} aria-label={save.soundOn ? 'Звук включён, выключить' : 'Звук выключен, включить'}>
          {save.soundOn ? '🔊' : '🔇'}
        </button>
      </header>

      <section className="hero">
        <p className="level" data-testid="level">Сегодня: {weekdayName(date)}, {difficultyLabel(date)}</p>
        <p className="hint">{longDate(date)}</p>
        <WeekDots today={date} played={played} />
        <p className={`streak ${streak.broken ? 'warn' : ''}`} data-testid="streak">{streakText(streak)}</p>
      </section>

      {storageOff && <p className="notice" role="alert">Прогресс не сохраняется в этом браузере: закроешь страницу, и серия пропадёт.</p>}

      {done ? (
        <Summary day={done} />
      ) : (
        <>
          <ul className="tiles" aria-label="Задания дня">
            {TILES.map((t) => <li key={t.title} className="tile"><div className="tile-mini">{t.mini}</div><span>{t.title}</span></li>)}
          </ul>
          <p className="hint" data-testid="yesterday-note">
            {waits ? `Вчерашнее ждёт: ${CONFIG.pairs} вчерашних пар, вспомни без подсказки.`
              : streak.broken ? 'Пары за пропущенный день пропали. Сегодня запомнишь новые.'
              : 'Вчерашних пар нет. Сегодня запомнишь новые, завтра спрошу.'}
          </p>
          {unfinishedOld && <p className="notice">Не доигран вызов за {longDate(unfinishedOld.date)}. Доиграй его, потом откроется сегодняшний.</p>}
          <button className="btn play-btn" onClick={() => go('challenge', resumeDate)}>
            {unfinishedOld ? 'Доиграть вызов' : progress ? 'Продолжить' : 'Играть'}
          </button>
          {progress && !unfinishedOld && <p className="hint">Вызов уже начат: продолжишь с того же места.</p>}
        </>
      )}

      <TrainCard go={go} rerender={() => patch({})} piggy={<PiggyCard go={go} />} />

      <nav className="links">
        <button className="btn secondary" onClick={() => go('path')}>Мой путь</button>
        <button className="btn secondary" onClick={() => go('about')}>Как это работает</button>
      </nav>
    </main>
  )
}

