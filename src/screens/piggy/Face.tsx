import { POS_LABEL, backOf, flagEmoji, flagsWork, frontOf, gapped, type Item } from '../../lib/deck'
import type { Dir } from '../../lib/piggy'

export function Flag({ iso }: { iso: string }) {
  if (!flagsWork()) return null // флаг — дополнение: без него карточка работает так же
  return <span className="pflag" aria-hidden="true" data-testid="pflag">{flagEmoji(iso)}</span>
}

export function Face({ item, dir, back }: { item: Item; dir: Dir; back: boolean }) {
  // Флаг стоит рядом с названием страны: на лицевой стороне — когда страну называем, на обратной — когда её угадывали.
  const flagHere = item.iso && ((dir === 'fwd' && !back) || (dir === 'rev' && back))
  const pos = item.pos && dir === 'fwd' && !back ? (item.label ?? POS_LABEL[item.pos] ?? '') : ''
  return (
    <div className="pface" data-testid={back ? 'piggy-back' : 'piggy-front'}>
      {flagHere && item.iso && <Flag iso={item.iso} />}
      <span className="ptext">{back ? backOf(item, dir) : frontOf(item, dir)}</span>
      {pos && <span className="hint small">{pos}</span>}
    </div>
  )
}

/** Фраза до ответа — только для слов, которые без неё понимаются по-разному. В обратную сторону слово спрятано. */
export function Context({ item, dir }: { item: Item; dir: Dir }) {
  if (!item.ctx) return null
  return (
    <div className="pextra" data-testid="piggy-context">
      <p lang="en">«{dir === 'fwd' ? item.example : gapped(item)}»</p>
      {dir === 'rev' && <p>{item.exampleRu}</p>}
    </div>
  )
}

/** После ответа: пример с переводом или пояснение к столице. */
export function Extra({ item }: { item: Item }) {
  if (item.example) return <div className="pextra" data-testid="piggy-extra"><p lang="en">«{item.example}»</p><p>{item.exampleRu}</p></div>
  const note = item.note ?? (item.a === item.b ? 'У страны и столицы одно название.' : '')
  return note ? <p className="pextra" data-testid="piggy-extra">{note}</p> : null
}
