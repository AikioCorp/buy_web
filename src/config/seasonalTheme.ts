export const CHRISTMAS_THEME_DEFAULT = true

const envFlag = import.meta.env.VITE_CHRISTMAS_THEME

export const IS_CHRISTMAS_THEME =
  envFlag !== undefined ? envFlag === 'true' : CHRISTMAS_THEME_DEFAULT

export function applySeasonalThemeClass(): void {
  if (typeof document !== 'undefined') {
    document.documentElement.classList.toggle('theme-christmas', IS_CHRISTMAS_THEME)
  }
}
