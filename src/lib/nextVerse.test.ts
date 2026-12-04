import { describe, expect, it } from 'vitest'
import type { Segment } from './db'
import { NEXT_MAX, expectedOpening, gradeNext, nextOptions, nextScore, nextTier, opening, tail, transitionsFor } from './nextVerse'

const seg = (id: string, text: string): Segment => ({ id, kind: 'bible', bookId: 'PSA', chapter: 23, verse: Number(id.slice(1)), text, original: text })
const all = [
  seg('v1', 'O Senhor é o meu pastor, nada me faltará.'),
  seg('v2', 'Deitar-me faz em verdes pastos; guia-me mansamente a águas tranquilas.'),
  seg('v3', 'Refrigera a minha alma; guia-me pelas veredas da justiça, por amor do seu nome.'),
  seg('v4', 'Ainda que eu andasse pelo vale da sombra da morte, não temeria mal algum.'),
  seg('v5', 'Preparas uma mesa perante mim na presença dos meus inimigos.'),
]

describe('transitionsFor', () => {
  it('pairs every verse with the one before it', () => {
    const t = transitionsFor(all.slice(1, 3), all)
    expect(t.map((x) => [x.prev.id, x.target.id])).toEqual([['v1', 'v2'], ['v2', 'v3']])
  })
  it('the very first verse of the memory has nothing before it', () => {
    expect(transitionsFor(all.slice(0, 2), all).map((x) => x.target.id)).toEqual(['v2'])
  })
  it('crosses a chunk boundary: the first verse of a later chunk follows the last verse of the one before', () => {
    expect(transitionsFor([all[3], all[4]], all).map((x) => [x.prev.id, x.target.id])).toEqual([['v3', 'v4'], ['v4', 'v5']])
  })
  it('works on a subset, in any order', () => {
    expect(transitionsFor([all[4], all[1]], all).map((x) => x.target.id)).toEqual(['v5', 'v2'])
  })
})

describe('what is shown', () => {
  it('cuts the end of a verse and the start of one', () => {
    expect(tail('Jesus wept.')).toBe('Jesus wept.') // short: shown whole
    expect(tail(all[0].text)).toBe('… Senhor é o meu pastor, nada me faltará.')
    expect(tail(all[3].text, 5)).toBe('… morte, não temeria mal algum.')
    expect(opening(all[3].text, 5)).toBe('Ainda que eu andasse pelo …')
    expect(opening('Jesus wept.', 7)).toBe('Jesus wept.')
  })
})

describe('nextOptions', () => {
  it('offers the right verse once among wrong ones, never the verse before it', () => {
    const tr = transitionsFor([all[2]], all)[0]
    for (let i = 0; i < 30; i++) {
      const o = nextOptions(tr, all, 4)
      expect(o).toHaveLength(4)
      expect(o.filter((s) => s.id === 'v3')).toHaveLength(1)
      expect(o.some((s) => s.id === 'v2')).toBe(false)
    }
  })
  it('offers fewer when the memory is small, never fewer than two', () => {
    const tiny = all.slice(0, 3)
    const tr = transitionsFor([tiny[2]], tiny)[0]
    expect(nextOptions(tr, tiny, 4)).toHaveLength(2) // the right one and the only other verse
    const two = all.slice(0, 2)
    expect(nextOptions(transitionsFor([two[1]], two)[0], two, 4)).toHaveLength(1) // nothing to choose from
  })
})

describe('grading what you give', () => {
  const expected = expectedOpening(all[1].text) // Deitar me faz em
  it('takes the first words', () => expect(expected).toEqual(['Deitar', 'me', 'faz', 'em']))
  it('level 1: first letters, ignoring case, spaces and punctuation', () => {
    expect(gradeNext(1, expected, 'dmfe')).toBe(true)
    expect(gradeNext(1, expected, 'D M F E')).toBe(true)
    expect(gradeNext(1, expected, 'dmfx')).toBe(false)
    expect(gradeNext(1, expected, '')).toBe(false)
  })
  it('level 2: the words, with small typos allowed', () => {
    expect(gradeNext(2, expected, 'deitar-me faz em')).toBe(true)
    expect(gradeNext(2, expected, 'Deitat me faz em')).toBe(true) // a typo in a longer word is forgiven
    expect(gradeNext(2, expected, 'Deitar me faz en')).toBe(false) // but not in a two-letter word
    expect(gradeNext(2, expected, 'Refrigera a minha')).toBe(false)
    expect(gradeNext(2, [], 'x')).toBe(false)
  })
})

describe('scores and levels', () => {
  it('first try 1, late 0.5, shown 0', () => expect(['first', 'late', 'shown'].map((o) => nextScore(o as 'first'))).toEqual([1, 0.5, 0]))
  it('recognition, then cued recall, then free recall', () => {
    expect([0, 1, 2, 3].map(nextTier)).toEqual([1, 2, 3, 3])
    expect(NEXT_MAX).toBe(3)
  })
})
