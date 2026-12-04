import { describe, expect, it } from 'vitest'
import { cleanForSpeech, guessLang, pickVoice, speechRate, speechRef } from './speech'

describe('guessLang', () => {
  it('tells Portuguese from English', () => {
    expect(guessLang('O Senhor é o meu pastor, nada me faltará.', 'en')).toBe('pt')
    expect(guessLang('The Lord is my shepherd; I shall not want.', 'pt')).toBe('en')
    expect(guessLang('Porque Deus amou o mundo de tal maneira que deu o seu Filho unigênito', 'en')).toBe('pt')
  })
  it('falls back when it cannot tell', () => {
    expect(guessLang('', 'pt')).toBe('pt')
    expect(guessLang('Amém', 'en')).toBe('en')
  })
})

describe('pickVoice', () => {
  const v = (lang: string, name: string) => ({ lang, name })
  it('prefers Brazilian Portuguese, then nicer names, and ignores other languages', () => {
    const voices = [v('en-US', 'Alex'), v('pt-PT', 'Joana'), v('pt-BR', 'Luciana'), v('pt-BR', 'Google português do Brasil')]
    expect(pickVoice(voices, 'pt')?.name).toBe('Google português do Brasil')
    expect(pickVoice(voices.filter((x) => x.name !== 'Google português do Brasil'), 'pt')?.name).toBe('Luciana')
    expect(pickVoice([v('pt-PT', 'Joana'), v('en-US', 'Alex')], 'pt')?.name).toBe('Joana')
  })
  it('understands underscores in language codes, and returns nothing when there is no voice', () => {
    expect(pickVoice([v('pt_BR', 'x')], 'pt')?.name).toBe('x')
    expect(pickVoice([v('en-GB', 'Daniel')], 'pt')).toBeUndefined()
    expect(pickVoice([], 'en')).toBeUndefined()
  })
})

describe('text for the voice', () => {
  it('says the reference in words, not as numbers with a colon', () => {
    expect(speechRef('Salmos', 23, 1, 'pt')).toBe('Salmos 23, versículo 1')
    expect(speechRef('Psalms', 23, 1, 'en')).toBe('Psalms 23, verse 1')
  })
  it('cleans stray numbering and spaces', () => {
    expect(cleanForSpeech('  O Senhor [1] é   meu\npastor ')).toBe('O Senhor é meu pastor')
  })
  it('slow is slower than normal', () => expect(speechRate('slow')).toBeLessThan(speechRate('normal')))
})
