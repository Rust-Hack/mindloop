import hero from './assets/mascot/hero.webp'
import wink from './assets/mascot/wink.webp'
import oops from './assets/mascot/oops.webp'

// Герой Mindloop: бирюзовый персонаж. Картинки нарисованы ChatGPT по заданию, исходники — assets-src/mascot/.
const SRC = { hero, wink, oops }
const ALT = { hero: 'Герой Mindloop', wink: 'Герой подмигивает: хороший результат', oops: 'Герой сочувствует: ой, почти' }

export type Pose = keyof typeof SRC

export function Mascot({ pose, size, className }: { pose: Pose; size: number; className?: string }) {
  return <img className={className} src={SRC[pose]} width={size} height={size} alt={ALT[pose]} data-testid={`mascot-${pose}`} decoding="async" />
}
