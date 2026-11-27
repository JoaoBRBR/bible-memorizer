import { useCallback } from 'react'
import { useSettings } from '../store'
import { format, type Lang, type TFn, type Vars } from './lang'
import { PT } from './pt'

/**
 * The English text IS the key. Portuguese comes from PT; anything missing falls back to English,
 * so a forgotten translation never breaks the screen (a test checks that none are missing).
 */
export function translate(lang: Lang, text: string, vars?: Vars): string {
  return format(lang === 'pt' ? (PT[text] ?? text) : text, vars)
}

export function useT(): TFn {
  const lang = useSettings((s) => s.lang)
  return useCallback((text, vars) => translate(lang, text, vars), [lang])
}
