import { IS_CHRISTMAS_THEME } from '../config/seasonalTheme'

interface BuyMoreLogoProps {
  className?: string
  showHat?: boolean
  alt?: string
}

export function BuyMoreLogo({
  className = 'h-10 w-auto',
  showHat = true,
  alt = 'Buy More',
}: BuyMoreLogoProps) {
  return (
    <span className="relative inline-flex items-center select-none">
      <img src="/logo.svg" alt={alt} className={`block ${className}`} />
      {IS_CHRISTMAS_THEME && showHat && (
        <svg
          viewBox="0 0 80 56"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
          className="pointer-events-none absolute left-[15.5%] -top-[3%] w-[19%] h-auto -rotate-12 origin-bottom drop-shadow-[0_1px_2px_rgba(0,0,0,0.35)]"
        >
          {/* Corps du chapeau */}
          <path
            d="M12 40C15 21 31 8 50 9C60 9.5 67 15 71 24C64 21 57 20 50 22C42 24.5 38 31 37 40H12Z"
            fill="#C81E2B"
          />
          {/* Ombre interne */}
          <path
            d="M36 40C37.5 30.5 42 24 50 21.5C56 19.6 62.5 20.5 69.5 23.2C64.5 16.2 57.5 12 48.5 11.8C36 11.5 26 20 22 40H36Z"
            fill="#9E1620"
            opacity="0.45"
          />
          {/* Reflet lumineux */}
          <path
            d="M18 35C21 22.5 31.5 14 44.5 13C36 16.5 28.5 24 25 35H18Z"
            fill="#EF4444"
            opacity="0.7"
          />
          {/* Bordure fourrure */}
          <rect x="6" y="36" width="52" height="12" rx="6" fill="#FFFFFF" />
          <path
            d="M10 44.5C14 46.5 22 47 32 47C42 47 50 46.2 55 44.2C53.8 46.6 51.3 48 48.5 48H12C9.8 48 7.9 46.7 7 44.8C8 44.4 9 44.1 10 44.5Z"
            fill="#E2E8F0"
          />
          {/* Pompon blanc */}
          <circle cx="71" cy="25" r="7" fill="#FFFFFF" />
          <path
            d="M75.5 29.8C74.2 31.2 72.4 32 70.4 32C67.2 32 64.6 29.8 64.1 26.8C65.7 28.5 68 29.4 70.5 29.3C72.4 29.2 74.1 28.6 75.5 29.8Z"
            fill="#E2E8F0"
          />
        </svg>
      )}
    </span>
  )
}
