export type Theme = 'system' | 'light' | 'dark'

export const resolveTheme = (pref: Theme, systemDark: boolean): 'light' | 'dark' =>
  pref === 'system' ? (systemDark ? 'dark' : 'light') : pref

const THEME_COLOR = { light: '#58cc02', dark: '#131f24' } as const

/** Put the resolved theme on <html> (CSS reads data-theme) and on the browser's theme colour. */
export function applyTheme(pref: Theme): void {
  const dark = typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches
  const theme = resolveTheme(pref, dark)
  document.documentElement.dataset.theme = theme
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLOR[theme])
}
