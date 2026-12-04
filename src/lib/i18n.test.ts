import { describe, expect, it } from 'vitest'
import { BANDS } from './coach'
import { levelLabel } from './fade'
import { detectLang, format, identityT } from './lang'
import { scanTranslationKeys } from './i18nScan'
import { translate } from './i18n'
import { ORDER_MAX, orderLevelLabel } from './order'
import { PT } from './pt'

/** Strings that reach t() through a variable, so the scanner can't see them. */
const DYNAMIC_KEYS = [
  'Review', 'Learn next', 'Start', 'Practice', // startLabel
  'Light', 'Dark', 'Auto', // theme options
  'Path', 'Details', 'Read', // memory tabs
  ...BANDS.flat().map((v) => v.label), // coach game names on the map
  ...Array.from({ length: ORDER_MAX + 1 }, (_, l) => orderLevelLabel(l)), // word-order levels
  levelLabel(5), '{n}% hidden', // practice levels
  'Short and easy', 'A few verses', 'Long and harder', // ideas sections
]

const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',')

describe('translations', () => {
  const used = [...scanTranslationKeys().keys(), ...DYNAMIC_KEYS]

  it('finds the strings in the source (scanner sanity check)', () => {
    expect(used.length).toBeGreaterThan(100)
    expect(used).toContain('Loading…')
    expect(used).toContain('{n} chunks')
  })

  it('has a Portuguese translation for every string the app uses', () => {
    const missing = [...new Set(used)].filter((k) => !(k in PT))
    expect(missing).toEqual([])
  })

  it('keeps the same {placeholders} in the translation as in the English', () => {
    const bad = Object.entries(PT).filter(([en, pt]) => placeholders(en) !== placeholders(pt)).map(([en]) => en)
    expect(bad).toEqual([])
  })

  it('has no leftover translations for strings the app no longer uses', () => {
    const unused = Object.keys(PT).filter((k) => !used.includes(k))
    expect(unused).toEqual([])
  })

  it('never translates an English string into itself by accident', () => {
    const same = Object.entries(PT).filter(([en, pt]) => en === pt && /[a-z]{4,}/i.test(en)).map(([en]) => en)
    // allowed: words identical in both languages
    expect(same.filter((s) => !['Memorizer', 'Backup', 'Normal', 'Link', 'Hint', 'Check', 'Details', 'Auto'].includes(s))).toEqual([])
  })
})

describe('translate', () => {
  it('returns English for en and falls back to English for unknown text', () => {
    expect(translate('en', 'Play')).toBe('Play')
    expect(translate('pt', 'No such string in the dictionary')).toBe('No such string in the dictionary')
  })
  it('fills placeholders in both languages', () => {
    expect(translate('en', '{n} verses', { n: 3 })).toBe('3 verses')
    expect(translate('pt', '{n} verses', { n: 3 })).toContain('3')
    expect(translate('pt', '{n} verses', { n: 3 })).not.toContain('{n}')
  })
  it('leaves unknown placeholders alone', () => expect(format('{a} and {b}', { a: 1 })).toBe('1 and {b}'))
  it('identityT is plain English', () => expect(identityT('{n} chunks', { n: 2 })).toBe('2 chunks'))
})

describe('detectLang', () => {
  it('picks Portuguese for any pt locale, English otherwise', () => {
    expect(detectLang({ language: 'pt-BR' })).toBe('pt')
    expect(detectLang({ language: 'pt-PT' })).toBe('pt')
    expect(detectLang({ language: 'en-US' })).toBe('en')
    expect(detectLang({ language: 'de' })).toBe('en')
    expect(detectLang(undefined)).toBe('en')
  })
})
