export type Lang = 'en' | 'pt'
export const LANGS: { id: Lang; label: string }[] = [
  { id: 'en', label: 'English' },
  { id: 'pt', label: 'Português' },
]

/** First-run language: Portuguese if the browser is set to it, otherwise English. */
export function detectLang(nav: Pick<Navigator, 'language'> | undefined = typeof navigator === 'undefined' ? undefined : navigator): Lang {
  return nav?.language?.toLowerCase().startsWith('pt') ? 'pt' : 'en'
}

export type Vars = Record<string, string | number>
/** Translate-and-fill function: `t('{n} verses', { n: 3 })`. */
export type TFn = (text: string, vars?: Vars) => string

/** Replace {name} placeholders. */
export function format(text: string, vars?: Vars): string {
  return vars ? text.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m)) : text
}

/** English passthrough, for code that runs outside React or in tests. */
export const identityT: TFn = (text, vars) => format(text, vars)
