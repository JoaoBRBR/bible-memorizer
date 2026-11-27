import { describe, expect, it } from 'vitest'
import {
  DECOY_COUNTS, ORDER_MAX, isSolved, markOrder, orderGapCount, orderLevelLabel, pickDecoys, pickVerseGaps, runScore, shuffle, shuffleUnsolved, verseScore,
} from './order'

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

describe('orderGapCount', () => {
  it('starts with 5 gaps per verse and grows, ending with the whole verse', () => {
    const counts = Array.from({ length: ORDER_MAX + 1 }, (_, l) => orderGapCount(l, 20))
    expect(counts).toEqual([5, 8, 10, 15, 20, 20])
  })
  it('never exceeds the verse and never decreases', () => {
    for (const n of [1, 3, 5, 7, 12]) {
      const counts = Array.from({ length: ORDER_MAX + 1 }, (_, l) => orderGapCount(l, n))
      expect(counts.every((c) => c <= n && c >= 1)).toBe(true)
      expect([...counts]).toEqual([...counts].sort((a, b) => a - b))
      expect(counts[ORDER_MAX]).toBe(n)
    }
  })
  it('makes a short verse fully a puzzle at the first level', () => expect(orderGapCount(0, 4)).toBe(4))
  it('clamps levels and handles empty verses', () => {
    expect(orderGapCount(-5, 20)).toBe(5)
    expect(orderGapCount(99, 20)).toBe(20)
    expect(orderGapCount(0, 0)).toBe(0)
  })
})

describe('pickVerseGaps', () => {
  const words = ['Blessed', 'are', 'the', 'poor', 'in', 'spirit,', '—', 'for', 'theirs', 'is', 'the', 'kingdom']
  it('returns the requested number of word indices, in order, skipping punctuation-only tokens', () => {
    const g = pickVerseGaps(words, 5, 'v')
    expect(g).toHaveLength(5)
    expect([...g]).toEqual([...g].sort((a, b) => a - b))
    expect(g).not.toContain(6)
    expect(pickVerseGaps(words, 99, 'v')).toHaveLength(11)
  })
  it('is nested: gaps at a lower count are still gaps at a higher count', () => {
    let prev = pickVerseGaps(words, 2, 'seed')
    for (const n of [4, 6, 9, 11]) {
      const cur = pickVerseGaps(words, n, 'seed')
      for (const i of prev) expect(cur).toContain(i)
      prev = cur
    }
  })
  it('is stable for a seed and differs between seeds', () => {
    expect(pickVerseGaps(words, 5, 'a')).toEqual(pickVerseGaps(words, 5, 'a'))
    const seeds = ['a', 'b', 'c', 'd', 'e'].map((x) => pickVerseGaps(words, 5, x).join())
    expect(new Set(seeds).size).toBeGreaterThan(1)
  })
})

describe('levels', () => {
  it('only the last two levels have decoys, increasing', () => {
    expect([...DECOY_COUNTS]).toEqual([0, 0, 0, 0, 2, 4])
  })
  it('every level has a label', () => {
    for (let l = 0; l <= ORDER_MAX; l++) expect(orderLevelLabel(l).length).toBeGreaterThan(0)
  })
})
