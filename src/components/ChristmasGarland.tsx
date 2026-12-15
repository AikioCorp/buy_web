import { useId, type CSSProperties } from 'react'
import { IS_CHRISTMAS_THEME } from '../config/seasonalTheme'

interface BulbDef {
  color: string
  glow: string
  group: 'a' | 'b' | 'c'
  offsetY: number
}

const BULB_PALETTE: BulbDef[] = [
  { color: '#ffd84d', glow: 'rgba(255, 216, 77, 0.95)', group: 'a', offsetY: 6 },
  { color: '#ff3b4e', glow: 'rgba(255, 59, 78, 0.95)', group: 'b', offsetY: 11 },
  { color: '#fff8d6', glow: 'rgba(255, 248, 214, 0.95)', group: 'c', offsetY: 13 },
  { color: '#34f5a8', glow: 'rgba(52, 245, 168, 0.92)', group: 'a', offsetY: 11 },
  { color: '#ffd84d', glow: 'rgba(255, 216, 77, 0.95)', group: 'c', offsetY: 6 },
  { color: '#ff3b4e', glow: 'rgba(255, 59, 78, 0.95)', group: 'b', offsetY: 4 },
]

// 30 ampoules réparties sur toute la largeur (les ampoules en trop sont masquées sur petit écran)
const BULBS = Array.from({ length: 30 }, (_, index) => ({
  ...BULB_PALETTE[index % BULB_PALETTE.length],
  id: index,
  mobileHidden: index % 2 === 1,
}))

export function ChristmasGarland() {
  const patternId = useId()

  if (!IS_CHRISTMAS_THEME) {
    return null
  }

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none select-none absolute left-0 right-0 top-full h-[30px] md:h-[34px] z-30 overflow-x-clip"
    >
      {/* Fil courbe discret */}
      <svg
        className="w-full h-[18px] block absolute top-0 left-0"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <pattern
            id={`garland-wire-${patternId}`}
            width="240"
            height="18"
            patternUnits="userSpaceOnUse"
          >
            <path
              d="M 0 2 Q 60 15 120 3 Q 180 15 240 2"
              stroke="#0a301b"
              strokeWidth="1.8"
              strokeOpacity="0.9"
              fill="none"
            />
          </pattern>
        </defs>
        <rect width="100%" height="18" fill={`url(#garland-wire-${patternId})`} />
      </svg>

      {/* Ampoules lumineuses avec vrai halo CSS */}
      <div className="relative flex items-start justify-around w-full px-2">
        {BULBS.map((bulb) => (
          <span
            key={bulb.id}
            className={`relative flex flex-col items-center ${bulb.mobileHidden ? 'hidden md:flex' : 'flex'}`}
            style={{ marginTop: `${bulb.offsetY}px` }}
          >
            {/* Douille */}
            <span className="w-[5px] h-[4px] rounded-t-[1px] bg-[#0a301b] block" />
            {/* Ampoule lumineuse */}
            <span
              className={`christmas-bulb christmas-bulb-${bulb.group} block w-[9px] h-[12px] md:w-[10px] md:h-[13px] rounded-full`}
              style={
                {
                  background: `radial-gradient(circle at 38% 32%, #ffffff 0%, ${bulb.color} 48%, ${bulb.color} 100%)`,
                  '--bulb-glow': bulb.glow,
                } as CSSProperties
              }
            />
          </span>
        ))}
      </div>
    </div>
  )
}
