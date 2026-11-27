import { describe, expect, it } from 'vitest'
import { DECOY_COUNTS, ORDER_MAX, isSolved, markOrder, pickDecoys, runScore, shuffle, shuffleUnsolved, verseScore } from './order'

// deterministic rng
const seq = (...xs: number[]) => { let i = 0; return () => xs[i++ % xs.length] }

describe('shuffle', () => {
  it('keeps all items and does not mutate the input', () => {
    const src = [1, 2, 3, 4, 5]
    const out = shuffle(src)
    expect([...out].sort()).toEqual([1, 2, 3, 4, 5])
    expect(src).toEqual([1, 2, 3, 4, 5])
  })
  it('shuffleUnsolved avoids returning the solved order when it can', () => {
    const solved = [1, 2, 3]
    // rng that would keep the identity once, then change it
    const out = shuffleUnsolved(solved, (a) => a.join() === '1,2,3', seq(0.99, 0.99, 0.0, 0.0))
    expect(out.join()).not.toBe('1,2,3')
  })
  it('handles 0 and 1 item without looping forever', () => {
    expect(shuffleUnsolved([], () => true)).toEqual([])
    expect(shuffleUnsolved([7], () => true)).toEqual([7])
  })
})

describe('pickDecoys', () => {
  const pool = ['the', 'poor', 'rich', 'Rich,', 'meek', '—', 'earth', 'sky']
  it('excludes verse words, punctuation-only tokens and duplicates', () => {
    const d = pickDecoys(pool, ['The', 'poor'], 10)
    expect(d.map((x) => x.toLowerCase().replace(/[^a-z]/g, '')).sort()).toEqual(['earth', 'meek', 'rich', 'sky'])
  })
  it('respects the count and returns fewer if the pool is small', () => {
    expect(pickDecoys(pool, [], 2)).toHaveLength(2)
    expect(pickDecoys(['a'], ['a'], 3)).toEqual([])
    expect(pickDecoys(pool, [], 0)).toEqual([])
  })
})

describe('markOrder / isSolved', () => {
  const exp = ['Blessed', 'are', 'the', 'poor,']
  it('marks each position, ignoring case and punctuation', () => {
    expect(markOrder(exp, ['blessed', 'the', 'the', 'POOR'])).toEqual([true, false, true, true])
  })
  it('marks extra words as wrong', () => expect(markOrder(['a'], ['a', 'b'])).toEqual([true, false]))
  it('is solved only when complete and all right', () => {
    expect(isSolved([true, true], 2)).toBe(true)
    expect(isSolved([true], 2)).toBe(false)
    expect(isSolved([true, false], 2)).toBe(false)
  })
})

describe('scoring', () => {
  it('verse score is the share right on the first check; 0 if shown', () => {
    expect(verseScore(3, 4, false)).toBe(0.75)
    expect(verseScore(4, 4, true)).toBe(0)
    expect(verseScore(5, 4, false)).toBe(1)
    expect(verseScore(0, 0, false)).toBe(0)
  })
  it('each hint costs one word, never below 0', () => {
    expect(verseScore(4, 4, false, 1)).toBe(0.75)
    expect(verseScore(4, 4, false, 4)).toBe(0)
    expect(verseScore(2, 4, false, 3)).toBe(0)
  })
  it('run score weighs verses by length', () => {
    expect(runScore([{ score: 1, words: 3 }, { score: 0, words: 1 }])).toBe(0.75)
    expect(runScore([])).toBe(0)
  })
  it('levels add decoys', () => {
    expect(DECOY_COUNTS[0]).toBe(0)
    expect(ORDER_MAX).toBe(DECOY_COUNTS.length - 1)
  })
})
