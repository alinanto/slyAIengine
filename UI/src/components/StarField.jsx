import { createRng } from '../game/index.js'

// Deep-space backdrop: fixed (seeded) stars, about a third of them twinkling.
// Positions are in percent so the field fills the board at any aspect ratio.
const STAR_COUNT = 380
const TINTS = ['#ffffff', '#ffffff', '#ffffff', '#cfe0ff', '#ffe9c4', '#ffd6e0']

function makeStars(seed = 7) {
  const rand = createRng(seed)
  return Array.from({ length: STAR_COUNT }, (_, i) => {
    const big = rand() < 0.08
    return {
      key: i,
      x: rand() * 100,
      y: rand() * 100,
      r: big ? 1.4 + rand() * 0.8 : 0.5 + rand() * 0.8,
      color: TINTS[Math.floor(rand() * TINTS.length)],
      opacity: 0.35 + rand() * 0.6,
      twinkle: rand() < 0.35,
      dur: 2 + rand() * 4,
      delay: -rand() * 6,
    }
  })
}

const STARS = makeStars()

export default function StarField() {
  return (
    <svg className="starfield" aria-hidden="true">
      {STARS.map(s => (
        <circle
          key={s.key} cx={`${s.x}%`} cy={`${s.y}%`} r={s.r} fill={s.color}
          opacity={s.opacity} className={s.twinkle ? 'star twinkle' : 'star'}
          style={s.twinkle ? { animationDuration: `${s.dur}s`, animationDelay: `${s.delay}s` } : undefined}
        />
      ))}
    </svg>
  )
}
