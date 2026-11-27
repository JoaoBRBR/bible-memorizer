import { describe, expect, it } from 'vitest'
import { getVerses, isOldTestament, type Translation } from './bible'

const t: Translation = {
  id: 'x', name: 'X', lang: 'en', license: 'public-domain',
  books: [
    { id: 'GEN', name: 'Genesis', chapters: [['a', 'b'], ['c']] },
    ...Array.from({ length: 38 }, (_, i) => ({ id: `B${i}`, name: `B${i}`, chapters: [] as string[][] })),
    { id: 'MAT', name: 'Matthew', chapters: [['m1']] },
  ],
}

describe('bible helpers', () => {
  it('returns 1-based verses', () => {
    expect(getVerses(t, 'GEN', 1)).toEqual([{ n: 1, text: 'a' }, { n: 2, text: 'b' }])
    expect(getVerses(t, 'GEN', 2)).toEqual([{ n: 1, text: 'c' }])
  })
  it('returns [] for unknown book or chapter', () => {
    expect(getVerses(t, 'NOPE', 1)).toEqual([])
    expect(getVerses(t, 'GEN', 9)).toEqual([])
  })
  it('splits testaments by position', () => {
    expect(isOldTestament(t, 'GEN')).toBe(true)
    expect(isOldTestament(t, 'MAT')).toBe(false)
  })
})
