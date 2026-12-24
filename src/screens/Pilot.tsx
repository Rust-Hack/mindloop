import { useEffect, useRef, useState, type MouseEvent } from 'react'
import { dayMonth } from '../lib/dates'
import { groups, headLines, keepUntil, lastDay, message, untilText, type Extra } from '../lib/pilot'
import { deleteFailed, deletePilot, pilotView, refresh, startPilot } from '../state'
import { copyText } from '../telegram'
import { Head } from '../ui/Head'
import { useTop } from '../ui/top'

const WHAT = [
  'Дни, когда были ответы в игре: каждый из 14 отдельно.',
  'Вызовы: сколько начато и закончено, где остановка в первом.',
  'Капсулы: сколько создано, открыто на следующий день и закончено, сколько пар собрано без подсказки и с вариантами.',
  'Подбор уровня: сколько заданий начато, сколько принято и какая доля верных вышла в первом обычном занятии.',
  'Тренировки, разборы ошибок и время в Копилке. Сколько карточек не поместилось в дневной лимит.',
]
const ASK: { [K in keyof Required<Extra>]: { q: string; options: { label: string; value: NonNullable<Extra[K]> }[] } } = {
  self: { q: 'Как получилось вернуться к первой капсуле?', options: [{ label: 'Без напоминания', value: 'без напоминания' }, { label: 'Мне напомнили', value: 'мне напомнили' }, { label: 'Не помню', value: 'не помню' }] },
  feel: { q: 'Как было после подбора?', options: [{ label: 'Легко', value: 'легко' }, { label: 'В самый раз', value: 'в самый раз' }, { label: 'Трудно', value: 'трудно' }, { label: 'По-разному', value: 'по-разному' }] },
  again: { q: 'Что хотелось повторить?', options: [{ label: 'Вызов', value: 'вызов' }, { label: 'Капсулу', value: 'капсулу' }, { label: 'Тренировку', value: 'тренировку' }, { label: 'Копилку', value: 'копилку' }, { label: 'Ничего', value: 'ничего' }] },
  duo: { q: 'С одним и тем же другом вы оба проходили вызов одного дня?', options: [{ label: 'Нет', value: 'нет' }, { label: 'В один день', value: 'в один день' }, { label: 'В два разных дня или больше', value: 'два раза или больше' }, { label: 'Не знаю', value: 'не знаю' }] },
}

/** На экране группа уже названа заголовком: «Вызовы · начато 7» → «Начато 7». В сообщении строки целиком. */
const plain = (title: string, l: string): string => { const x = l.startsWith(`${title} · `) ? l.slice(title.length + 3) : l; return x.charAt(0).toUpperCase() + x.slice(1) }

type Phase = 'main' | 'ask' | 'text' | 'delete'
/** Экран только что сменился: второе касание двойного нажатия попало бы в новую кнопку на том же месте. */
const DOUBLE_MS = 450

/** «Итоги теста»: согласие, итог на этом устройстве, сообщение автору и удаление. Ничего не отправляет: текст человек копирует сам. */
export function Pilot({ onBack, onPlay }: { onBack: () => void; onPlay: () => void }) {
  const [phase, setPhase] = useState<Phase>('main')
  const [what, setWhat] = useState(false)
  const [failed, setFailed] = useState(false)
  const [deleted, setDeleted] = useState(false)
  // Ответы живут только в этом черновике: вышел с экрана — их нет.
  const [x, setX] = useState<Extra>({})
  const [copied, setCopied] = useState<'' | 'ok' | 'fail'>('')
  const text = useRef<HTMLPreElement>(null)
  const changedAt = useRef(-DOUBLE_MS)
  const calm = (e: MouseEvent) => { if (performance.now() - changedAt.current < DOUBLE_MS) e.stopPropagation() }
  useEffect(() => refresh(), []) // срок и дата — до показа чисел
  const v = pilotView()
  useTop(`${phase}${v ? '+' : ''}`)
  const head = (back: () => void, label = 'Итоги теста') => <Head label={label} onBack={back} />

  const remove = () => { deletePilot(); setX({}); setCopied(''); setPhase('main'); setDeleted(true); changedAt.current = performance.now() }

  if (deleteFailed()) {
    return (
      <main className="screen block-intro" data-testid="pilot-stuck" onClickCapture={calm}>
        {head(onBack)}
        <h2>Не удалось удалить итог с телефона</h2>
        <p role="alert">До удаления он может вернуться при следующем запуске. Подсчёт остановлен.</p>
        <button className="btn" onClick={remove}>Повторить удаление</button>
        <button className="btn secondary" onClick={onPlay}>К игре</button>
      </main>
    )
  }

  if (!v) {
    return (
      <main className="screen block-intro" data-testid="pilot-off" onClickCapture={calm}>
        {head(onBack)}
        {deleted && <p className="notice" role="status">Итог удалён. Игра сохранена.</p>}
        <h2>Проверить игру за 14 дней</h2>
        <p>На этом устройстве посчитаем игровые дни, вызовы, капсулы, подбор уровня, тренировки, разборы и время в Копилке. Без имён, переписки и текста карточек. Считаем только с момента старта.</p>
        <p>Итог увидишь сначала ты. Ничего не отправим автоматически. Можно остановиться и удалить итог, игра сохранится.</p>
        <p>Выбери один способ входа на этом телефоне и пользуйся им все 14 дней — Telegram или один браузер. При очистке данных итог может пропасть.</p>
        {failed && <p className="notice" role="alert">Сейчас телефон не сохраняет итог. Можно играть без теста.</p>}
        <button className="btn" onClick={() => { const ok = startPilot(); setFailed(!ok); setDeleted(false); if (ok) changedAt.current = performance.now() }}>{failed ? 'Повторить' : 'Начать 14 дней'}</button>
        <button className="btn secondary" onClick={onBack}>{failed ? 'Играть без теста' : 'Не сейчас'}</button>
        <button className="link" aria-expanded={what} onClick={() => setWhat(!what)}>Что именно считаем</button>
        {what && (
          <div className="chart-card" data-testid="pilot-what">
            <ul className="facts-list">{WHAT.map((l) => <li key={l}>{l}</li>)}</ul>
            <p className="hint">Сегодня считается первым днём, дата меняется в полночь по Минску. Итог хранится ещё 7 дней после конца и стирается, когда откроешь игру позже. Если друзья уже включены, их настройки действуют отдельно.</p>
          </div>
        )}
      </main>
    )
  }

  const { p, day, back } = v
  if (phase === 'delete') {
    return (
      <main className="screen block-intro" data-testid="pilot-delete">
        {head(() => setPhase('main'))}
        <h2>Удалить данные теста?</h2>
        <p>Уровни, капсулы и карточки останутся. Уже отправленные сообщения останутся в выбранных чатах.</p>
        <button className="btn" onClick={remove}>Удалить данные теста</button>
        <button className="btn secondary" onClick={() => setPhase('main')}>Отмена</button>
      </main>
    )
  }

  if (phase === 'ask') {
    const tried = p.fit.taken - p.fit.dropped > 0 && p.fit.low + p.fit.mid + p.fit.high + p.fit.all > 0
    const keys = (['self', 'feel', 'again', 'duo'] as const).filter((k) => (k === 'self' ? !!p.first?.open : k === 'feel' ? tried : true))
    const skip = () => { setX({}); setPhase('text') }
    return (
      <main className="screen block-intro" data-testid="pilot-ask">
        {head(() => setPhase('main'))}
        <p className="lead small">Можно ответить не на всё или не отвечать совсем. Ответы попадут только в текст, который ты увидишь дальше.</p>
        {keys.map((k) => (
          <fieldset key={k} className="ask">
            <legend>{ASK[k].q}</legend>
            <div className="ask-opts">
              {ASK[k].options.map((o) => (
                <button key={o.value} aria-pressed={x[k] === o.value} onClick={() => setX((old) => { const { [k]: was, ...rest } = old; return was === o.value ? rest : { ...rest, [k]: o.value } })}>{o.label}</button>
              ))}
            </div>
          </fieldset>
        ))}
        <button className="btn" onClick={() => { setCopied(''); setPhase('text') }}>Посмотреть текст</button>
        <button className="btn secondary" onClick={skip}>Пропустить вопросы</button>
      </main>
    )
  }

  if (phase === 'text') {
    const body = message(p, day, x)
    const select = () => { const el = text.current; const s = globalThis.getSelection(); if (el && s) s.selectAllChildren(el) }
    return (
      <main className="screen block-intro" data-testid="pilot-text">
        {head(() => setPhase('ask'))}
        <h2>Проверь сообщение</h2>
        <p className="hint">Здесь весь текст. В чате будет видно, кто его отправил.</p>
        <pre className="chat" data-testid="pilot-message" ref={text}>{body.split('\n').map((l, i, all) => <span key={l} className="msg-line">{l}{i < all.length - 1 ? '\n' : ''}</span>)}</pre>
        {copied === 'fail'
          ? <button className="btn" onClick={select}>Выделить текст</button>
          : <button className="btn" onClick={() => void copyText(body).then((ok) => setCopied(ok ? 'ok' : 'fail'))}>Скопировать итог</button>}
        {copied === 'ok' && <p className="notice" role="status">Скопировано. Открой личный чат с автором игры, вставь текст и нажми «Отправить».</p>}
        {copied === 'fail' && <p className="notice" role="status">Выдели текст, скопируй и вставь в личный чат.</p>}
        <button className="btn secondary" onClick={() => { setCopied(''); setPhase('ask') }}>Изменить ответы</button>
        <button className="link" onClick={() => { setX({}); setCopied(''); setPhase('main') }}>Закрыть</button>
      </main>
    )
  }

  return (
    <main className="screen block-intro" data-testid="pilot-on" onClickCapture={calm}>
      {head(onBack, 'Настройки')}
      <h2>Итоги теста</h2>
      <p className="lead small" data-testid="pilot-term">{p.over ? 'Тест завершён · 14 дней' : `День ${day} из 14 · до ${untilText(lastDay(p))}`}</p>
      {back && <p className="notice" role="alert">Проверь дату телефона. Подсчёт пока приостановлен.</p>}
      {p.gap && <p className="notice">Часть данных могла не сохраниться.</p>}
      <ul className="pilot-head" data-testid="pilot-head">{headLines(p, day).map((l) => <li key={l}>{l}</li>)}</ul>
      {!p.over && <p className="hint">Играй как обычно. Итог можно посмотреть здесь в любой день.</p>}
      {p.over ? <button className="btn" onClick={() => setPhase('ask')}>Подготовить сообщение</button> : <button className="btn" onClick={onPlay}>К игре</button>}
      {!p.over && <button className="btn secondary" onClick={() => setPhase('ask')}>Подготовить сообщение</button>}
      <button className="link" aria-expanded={what} onClick={() => setWhat(!what)}>Как {p.over ? 'прошли две недели' : 'идут две недели'} {what ? '▴' : '▾'}</button>
      {what && groups(p, day).map((g) => (
        <section key={g.id} className="chart-card" data-testid={`pilot-${g.id}`}>
          <h3>{g.title}</h3>
          <ul className="facts-list">{g.lines.map((l) => <li key={l}>{plain(g.title, l)}</li>)}</ul>
        </section>
      ))}
      <p className="hint">Данные теста хранятся на этом устройстве. {p.over ? `Итог доступен до ${untilText(keepUntil(p))}.` : `Начало — ${dayMonth(p.start)}. Сегодня считается, дата меняется в полночь по Минску.`}</p>
      <button className="link danger" onClick={() => setPhase('delete')}>{p.over ? 'Удалить итог' : 'Остановить и удалить'}</button>
    </main>
  )
}
