import { describe, expect, it } from 'vitest'
import {
  LEVELS, MAX_LEVEL, expectedFor, hash01, judgeLetters, judgeWord, maskWord, nextLevel, wordScore, isScorable,
} from './fade'

describe('hash01', () => {
  it('is stable and within [0,1)', () => {
    expect(hash01('a:1')).toBe(hash01('a:1'))
    for (const s of ['', 'a', 'zzz:99']) expect(hash01(s)).toBeGreaterThanOrEqual(0), expect(hash01(s)).toBeLessThan(1)
  })
})

describe('maskWord', () => {
  const hidden = (s: string) => [...s].filter((c) => c === '_').length
  it('keeps punctuation and length', () => {
    const m = maskWord('espírito,', 2, 'seed')
    expect(m).toHaveLength('espírito,'.length)
    expect(m.endsWith(',')).toBe(true)
  })
  it('hides more (never fewer) letters as the level rises, and keeps the same ones hidden', () => {
    const word = 'Bem-aventurados'
    let prev = maskWord(word, 0, 's1')
    for (let level = 1; level <= MAX_LEVEL; level++) {
      const cur = maskWord(word, level, 's1')
      expect(hidden(cur)).toBeGreaterThanOrEqual(hidden(prev))
      for (let i = 0; i < word.length; i++) if (prev[i] === '_') expect(cur[i]).toBe('_')
      prev = cur
    }
  })
  it('hides every letter at the last level but not the hyphen', () => {
    expect(maskWord('Bem-aventurados', MAX_LEVEL, 'x')).toBe('___-___________')
  })
  it('is deterministic for the same seed', () => expect(maskWord('pobres', 1, 'a')).toBe(maskWord('pobres', 1, 'a')))
  it('clamps out-of-range levels', () => {
    expect(maskWord('abc', -3, 'a')).toBe(maskWord('abc', 0, 'a'))
    expect(maskWord('abc', 99, 'a')).toBe('___')
  })
  it('has increasing level fractions ending at 1', () => {
    expect([...LEVELS]).toEqual([...LEVELS].sort((a, b) => a - b))
    expect(LEVELS[MAX_LEVEL]).toBe(1)
  })
})

describe('expectedFor', () => {
  it('whole word for the type variant', () => expect(expectedFor('Espírito,', 'type')).toBe('espirito'))
  it('one letter per hyphenated part for the letters variant', () => {
    expect(expectedFor('Bem-aventurados', 'letters')).toBe('ba')
    expect(expectedFor('Reino', 'letters')).toBe('r')
    expect(expectedFor('é', 'letters')).toBe('e')
  })
})

describe('isScorable', () => {
  it('skips pure punctuation', () => { expect(isScorable('—')).toBe(false); expect(isScorable('a')).toBe(true) })
})

describe('judgeLetters', () => {
  it('accepts the first letter, ignoring case and accents', () => {
    expect(judgeLetters('Espírito', 'e')).toBe('match')
    expect(judgeLetters('espírito', 'E')).toBe('match')
    expect(judgeLetters('Éden', 'e')).toBe('match')
  })
  it('rejects a wrong letter', () => expect(judgeLetters('Reino', 'x')).toBe('wrong'))
  it('waits for the second letter of a hyphenated word', () => {
    expect(judgeLetters('Bem-aventurados', 'b')).toBe('pending')
    expect(judgeLetters('Bem-aventurados', 'ba')).toBe('match')
    expect(judgeLetters('Bem-aventurados', 'bx')).toBe('wrong')
  })
  it('ignores blanks', () => expect(judgeLetters('Reino', ' ')).toBe('pending'))
})

describe('judgeWord', () => {
  it('accepts an exact word immediately', () => expect(judgeWord('pobres,', 'Pobres', false)).toBe('match'))
  it('waits while the word is incomplete', () => expect(judgeWord('pobres', 'pob', false)).toBe('pending'))
  it('accepts a typo as close on submit', () => expect(judgeWord('pobres', 'pobrez', true)).toBe('close'))
  it('rejects a different word on submit', () => expect(judgeWord('pobres', 'ricos', true)).toBe('wrong'))
  it('does not treat a space in a hyphenated word as a submit', () => {
    expect(judgeWord('Bem-aventurados', 'bem ', true)).toBe('pending')
    expect(judgeWord('Bem-aventurados', 'bem aventurados', false)).toBe('match')
  })
  it('accepts a hyphenless spelling of a hyphenated word', () => expect(judgeWord('Bem-aventurados', 'bemaventurados', false)).toBe('match'))
})

describe('wordScore & nextLevel', () => {
  it('scores first try 1, retry/typo 0.5, revealed 0', () => {
    expect(wordScore({ revealed: false, mistakes: 0, close: false })).toBe(1)
    expect(wordScore({ revealed: false, mistakes: 2, close: false })).toBe(0.5)
    expect(wordScore({ revealed: false, mistakes: 0, close: true })).toBe(0.5)
    expect(wordScore({ revealed: true, mistakes: 0, close: false })).toBe(0)
  })
  it('levels up after a strong run, capped at the max', () => {
    expect(nextLevel(0, 0.9)).toEqual({ level: 1, change: 'up' })
    expect(nextLevel(MAX_LEVEL, 1)).toEqual({ level: MAX_LEVEL, change: 'same' })
  })
  it('levels down after a weak run, floored at 0', () => {
    expect(nextLevel(3, 0.3)).toEqual({ level: 2, change: 'down' })
    expect(nextLevel(0, 0.1)).toEqual({ level: 0, change: 'same' })
  })
  it('respects a custom maximum level', () => expect(nextLevel(3, 1, 3)).toEqual({ level: 3, change: 'same' }))
  it('stays in between', () => expect(nextLevel(2, 0.7)).toEqual({ level: 2, change: 'same' }))
})
