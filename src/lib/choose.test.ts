import { describe, expect, it } from 'vitest'
import { CHOOSE_MAX, bare, chooseLevelLabel, chooseOptionCount, chooseOptions, chooseScore } from './choose'
import { orderGapCount } from './order'
import { normalize } from './typing'

const verse = 'O Senhor é o meu pastor, nada me faltará.'.split(' ')
const pool = 'Deitar-me faz em verdes pastos; guia-me mansamente a águas tranquilas. Refrigera a minha alma, e guia-me pelas veredas da justiça por amor do seu nome'.split(' ')

describe('chooseOptions', () => {
  it('offers the right word once, plus the wrong ones, in a random order', () => {
    for (let i = 0; i < 30; i++) {
      const opts = chooseOptions('pastor,', verse, pool, 4)
      expect(opts).toHaveLength(4)
      expect(opts.filter((o) => normalize(o) === 'pastor')).toHaveLength(1)
      expect(new Set(opts.map(normalize)).size).toBe(4)
    }
    const firsts = new Set(Array.from({ length: 40 }, () => chooseOptions('pastor,', verse, pool, 4)[0]))
    expect(firsts.size).toBeGreaterThan(1) // not always in the same place
  })
  it('wrong words come from outside the verse', () => {
    const inVerse = new Set(verse.map((w) => normalize(w)))
    for (let i = 0; i < 20; i++) {
      for (const o of chooseOptions('pastor,', verse, pool, 5).filter((o) => normalize(o) !== 'pastor')) expect(inVerse.has(normalize(o)), o).toBe(false)
    }
  })
  it('strips punctuation so an option does not show where it goes', () => {
    for (const o of chooseOptions('faltará.', verse, pool, 5)) expect(o).toBe(bare(o))
    expect(bare('“Bem-aventurados,')).toBe('Bem-aventurados')
  })
  it('still works when the memory is a single verse (nothing else to borrow)', () => {
    const opts = chooseOptions('pastor,', verse, verse, 4)
    expect(opts).toHaveLength(4)
    expect(opts.filter((o) => normalize(o) === 'pastor')).toHaveLength(1)
    expect(new Set(opts.map(normalize)).size).toBe(4)
  })
  it('offers fewer rather than repeating when there are not enough words at all', () => {
    const opts = chooseOptions('Amém', ['Amém'], ['Amém'], 4)
    expect(opts).toEqual(['Amém'])
  })
})

describe('levels and score', () => {
  it('4 options early, 5 later', () => expect([0, 1, 2, 3, 4].map(chooseOptionCount)).toEqual([4, 4, 4, 5, 5]))
  it('uses the gap plan of word order, up to whole verses', () => {
    expect(CHOOSE_MAX).toBe(4)
    expect(orderGapCount(0, 30)).toBe(5)
    expect(orderGapCount(CHOOSE_MAX, 30)).toBe(30)
  })
  it('scores the gaps got right on the first tap, 0 when shown', () => {
    expect(chooseScore(5, 5, false)).toBe(1)
    expect(chooseScore(3, 6, false)).toBe(0.5)
    expect(chooseScore(5, 5, true)).toBe(0)
    expect(chooseScore(0, 0, false)).toBe(0)
  })
  it('labels the levels', () => {
    expect(chooseLevelLabel(0, (s) => s)).toBe('5 gaps per verse')
    expect(chooseLevelLabel(4, (s) => s)).toBe('whole verses')
  })
})
