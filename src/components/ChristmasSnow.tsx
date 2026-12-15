import { IS_CHRISTMAS_THEME } from '../config/seasonalTheme'

interface SnowflakeConfig {
  left: string
  glyph: '❄' | '❅' | '•'
  size: string
  duration: string
  delay: string
  opacity: number
  mobileHidden?: boolean
}

const HEADER_SNOWFLAKES: SnowflakeConfig[] = [
  { left: '3%', glyph: '❄', size: '11px', duration: '9.5s', delay: '0s', opacity: 0.65 },
  { left: '9%', glyph: '•', size: '9px', duration: '12s', delay: '-3s', opacity: 0.5, mobileHidden: true },
  { left: '16%', glyph: '❅', size: '12px', duration: '10.5s', delay: '-6s', opacity: 0.7 },
  { left: '23%', glyph: '•', size: '8px', duration: '13s', delay: '-1.5s', opacity: 0.48, mobileHidden: true },
  { left: '30%', glyph: '❄', size: '10px', duration: '11s', delay: '-4.5s', opacity: 0.6 },
  { left: '37%', glyph: '•', size: '10px', duration: '9.2s', delay: '-7.2s', opacity: 0.55, mobileHidden: true },
  { left: '44%', glyph: '❅', size: '13px', duration: '12.5s', delay: '-2s', opacity: 0.72 },
  { left: '51%', glyph: '•', size: '8px', duration: '10.8s', delay: '-5.5s', opacity: 0.45, mobileHidden: true },
  { left: '58%', glyph: '❄', size: '11px', duration: '11.4s', delay: '-8.2s', opacity: 0.68 },
  { left: '65%', glyph: '•', size: '9px', duration: '13.5s', delay: '-3.5s', opacity: 0.5, mobileHidden: true },
  { left: '72%', glyph: '❅', size: '12px', duration: '9.8s', delay: '-6.5s', opacity: 0.75 },
  { left: '78%', glyph: '•', size: '8px', duration: '11.8s', delay: '-1s', opacity: 0.48, mobileHidden: true },
  { left: '84%', glyph: '❄', size: '10px', duration: '10.2s', delay: '-4s', opacity: 0.62 },
  { left: '90%', glyph: '•', size: '9px', duration: '12.8s', delay: '-7.8s', opacity: 0.52, mobileHidden: true },
  { left: '95%', glyph: '❅', size: '11px', duration: '10.6s', delay: '-2.6s', opacity: 0.66 },
]

const SUBTLE_SNOWFLAKES: SnowflakeConfig[] = [
  { left: '6%', glyph: '❄', size: '10px', duration: '12s', delay: '0s', opacity: 0.35 },
  { left: '19%', glyph: '•', size: '8px', duration: '14s', delay: '-4s', opacity: 0.28, mobileHidden: true },
  { left: '33%', glyph: '❅', size: '11px', duration: '13s', delay: '-7s', opacity: 0.38 },
  { left: '48%', glyph: '•', size: '9px', duration: '15s', delay: '-2s', opacity: 0.28, mobileHidden: true },
  { left: '61%', glyph: '❄', size: '10px', duration: '12.5s', delay: '-5.5s', opacity: 0.35 },
  { left: '74%', glyph: '•', size: '8px', duration: '14.5s', delay: '-8.5s', opacity: 0.3, mobileHidden: true },
  { left: '86%', glyph: '❅', size: '11px', duration: '13.2s', delay: '-3s', opacity: 0.4 },
  { left: '94%', glyph: '•', size: '8px', duration: '15.2s', delay: '-6.2s', opacity: 0.25, mobileHidden: true },
]

interface ChristmasSnowProps {
  variant?: 'header' | 'subtle'
}

export function ChristmasSnow({ variant = 'header' }: ChristmasSnowProps) {
  if (!IS_CHRISTMAS_THEME) {
    return null
  }

  const flakes = variant === 'subtle' ? SUBTLE_SNOWFLAKES : HEADER_SNOWFLAKES

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden select-none z-0"
    >
      {flakes.map((flake, index) => (
        <span
          key={index}
          className={`christmas-snowflake ${flake.mobileHidden ? 'hidden md:block' : 'block'}`}
          style={{
            left: flake.left,
            fontSize: flake.size,
            animationDuration: flake.duration,
            animationDelay: flake.delay,
            opacity: flake.opacity,
          }}
        >
          {flake.glyph}
        </span>
      ))}
    </div>
  )
}
