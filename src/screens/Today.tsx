import { difficultyLabel } from '../lib/difficulty'
import { dayMonth, longDate, weekdayName } from '../lib/dates'
import type { Miss } from '../lib/misses'
import { streakText } from '../lib/score'
import { storageWorks } from '../storage'
import { Mascot } from '../Mascot'
import { capsuleWaits, getOld, getProgress, getSave, getStreak, patch, setOld, TEST, today, yesterdayRecord } from '../state'
import { setSoundEnabled } from '../sound'
import { pendingInvite, skipInvite } from '../social'
import { Glyph } from '../ui/Glyph'
import { WeekDots } from '../ui/WeekDots'
import { CapsuleCard } from './CapsuleCard'
import { FriendsCard } from './FriendsCard'
import { PiggyCard } from './PiggyCard'
import { Summary } from './Summary'
import { TrainCard } from './TrainCard'

export type Route = 'today' | 'challenge' | 'old' | 'capsule' | 'review' | 'path' | 'pilot' | 'about' | 'training' | 'probe' | 'piggy' | 'friends' | 'consent' | 'invite'

/** Миниатюры заданий на плитках: по ним сразу видно, что это за задание. */
const TILES = [
  { title: 'Найди на месте', mini: (
    <div className="mini-grid" aria-hidden="true"><i /><i><Glyph id="circle-blue" size={22} /></i><i /><i /><i /><i><Glyph id="star-orange" size={22} /></i></div>
  ) },
  { title: 'Где мигнуло', mini: (
    <svg width="64" height="40" viewBox="0 0 64 40" aria-hidden="true"><circle cx="32" cy="20" r="3" fill="var(--text)" /><circle cx="9" cy="20" r="7" fill="var(--accent)" /><circle cx="55" cy="20" r="7" fill="none" stroke="var(--hint)" strokeWidth="2" /></svg>
  ) },
  { title: 'Счёт на лету', mini: <div className="mini-sum" aria-hidden="true">7 + 5</div> },
  { title: 'Капсула на завтра', mini: <div className="mini-sum small" aria-hidden="true">маяк <Glyph id="star-blue" size={26} /></div> },
]

export function Today({ go, onReview }: { go: (r: Route) => void; onReview: (m: Miss) => void }) {
  const save = getSave()
  const date = today()
  const done = save.days[date]
  const streak = getStreak()
  const saved = getProgress()
  const progress = saved && saved.date === date ? saved : null
  const old = getOld()
  /** Пары, показанные вчера прошлой версией игры: спросим их один раз по-старому. */
  const waits = yesterdayRecord(date)?.memorized === true && !done && (!progress || (progress.hadYesterday && progress.n === 0))
  const played = new Set(Object.keys(save.days))
  const toggleSound = () => { setSoundEnabled(!save.soundOn); patch({ soundOn: !save.soundOn }) }
  const invite = pendingInvite()
  /** Ещё ничего не играл: пустая неделя и «серия 0» ему ни к чему. */
  const newbie = played.size === 0 && !progress && !old && !save.capsule
  const playLabel = progress ? 'Продолжить вызов' : 'Сразу к вызову'
  const storageOff = !TEST && !storageWorks()

  return (
    <main className="screen today">
      <header className="top">
        <Mascot pose="hero" size={56} className="top-hero" />
        <div className="top-text">
          <h1>Mindloop</h1>
          <p className="hint">Три задания, около 4 минут</p>
        </div>
        <button className="icon-btn" onClick={toggleSound} aria-pressed={save.soundOn} aria-label={save.soundOn ? 'Звук включён, выключить' : 'Звук выключен, включить'}>
          {save.soundOn ? '🔊' : '🔇'}
        </button>
      </header>

      <section className="hero">
        <p className="level" data-testid="level">Сегодня: {weekdayName(date)}, {difficultyLabel(date)}</p>
        <p className="hint">{longDate(date)}</p>
        {newbie ? <p className="streak" data-testid="first-note">Три задания сегодня. Завтра проверим, что ты запомнишь.</p> : (
          <>
            <WeekDots today={date} played={played} />
            <p className={`streak ${streak.broken ? 'warn' : ''}`} data-testid="streak">{streakText(streak)}</p>
          </>
        )}
      </section>

      {storageOff && <p className="notice" role="alert">Прогресс не сохраняется в этом браузере: закроешь страницу, и серия пропадёт.</p>}

      <CapsuleCard go={go} playLabel={done ? null : playLabel} />

      {done ? (
        <Summary day={done} onReview={onReview} />
      ) : (
        <>
          <ul className="tiles" aria-label="Задания дня">
            {TILES.map((t) => <li key={t.title} className="tile"><div className="tile-mini">{t.mini}</div><span>{t.title}</span></li>)}
          </ul>
          {waits && <p className="hint" data-testid="yesterday-note">Вчерашние пять пар спрошу первыми, как раньше: выбор из вариантов.</p>}
          {!capsuleWaits() && (
            <button className="btn play-btn" onClick={() => go('challenge')}>
              {progress ? 'Продолжить' : old ? 'Играть сегодня' : 'Играть'}
            </button>
          )}
          {progress && <p className="hint">Вызов уже начат: продолжишь с того же места.</p>}
        </>
      )}

      {invite && (
        <div className="notice invite-line" data-testid="invite-line">
          <p>Тебя пригласили в друзья</p>
          <div className="link-row">
            <button className="link" onClick={() => go('invite')}>Посмотреть</button>
            <button className="link" onClick={() => skipInvite(invite)}>Не сейчас</button>
          </div>
        </div>
      )}

      {old && (
        <div className="notice old-attempt" data-testid="old-attempt">
          <p>Вызов за {dayMonth(old.date)} остался недоигранным. Доиграть можно вне зачёта: в серию он не пойдёт.</p>
          <div className="link-row">
            <button className="link" onClick={() => go('old')}>Доиграть вне зачёта</button>
            <button className="link" onClick={() => { setOld(null); patch({}) }}>Убрать</button>
          </div>
        </div>
      )}

      <TrainCard go={go} rerender={() => patch({})} piggy={<PiggyCard go={go} />} />

      <FriendsCard go={go} />

      <nav className="links">
        <button className="btn secondary" onClick={() => go('path')}>Мой путь</button>
        <button className="btn secondary" onClick={() => go('about')}>Как это работает</button>
      </nav>
    </main>
  )
}

