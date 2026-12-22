import hero from './assets/mascot/hero.webp'
import wink from './assets/mascot/wink.webp'
import oops from './assets/mascot/oops.webp'
import hello from './assets/mascot/hello.webp'
import capsule from './assets/mascot/capsule.webp'
import cards from './assets/mascot/cards.webp'
import friends from './assets/mascot/friends.webp'
import win from './assets/mascot/win.webp'
import train from './assets/mascot/train.webp'

// Герой Mindloop: бирюзовый персонаж. Картинки нарисованы ChatGPT по заданию, исходники — assets-src/mascot/.
const SRC = { hero, wink, oops, hello, capsule, cards, friends, win, train }
const ALT = { hero: 'Герой Mindloop', wink: 'Герой подмигивает: хороший результат', oops: 'Герой сочувствует: ой, почти', hello: 'Герой машет рукой', capsule: 'Герой держит капсулу', cards: 'Герой с карточками', friends: 'Герой и друг дают пять', win: 'Герой радуется', train: 'Герой в спортивной повязке' }

export type Pose = keyof typeof SRC

export function Mascot({ pose, size, className }: { pose: Pose; size: number; className?: string }) {
  return <img className={className} src={SRC[pose]} width={size} height={size} alt={ALT[pose]} data-testid={`mascot-${pose}`} decoding="async" />
}
