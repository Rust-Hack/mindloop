import { SRC } from './mascots'

const ALT = { hero: 'Герой Mindloop', wink: 'Герой подмигивает: хороший результат', oops: 'Герой сочувствует: ой, почти', hello: 'Герой машет рукой', capsule: 'Герой держит капсулу', cards: 'Герой с карточками', friends: 'Герой и друг дают пять', win: 'Герой радуется', train: 'Герой в спортивной повязке' }

export type Pose = keyof typeof SRC

export function Mascot({ pose, size, className }: { pose: Pose; size: number; className?: string }) {
  return <img className={className} src={SRC[pose]} width={size} height={size} alt={ALT[pose]} data-testid={`mascot-${pose}`} decoding="async" />
}
