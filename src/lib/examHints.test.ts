import { describe, expect, it } from 'vitest'
import { FREE_HINTS, HINT_COST, extraHints, hintPenalty, hintPlan, maskedWord, maxHints, revealedAfter, scoreWithHints } from './examHints'

const words = 'Blessed are the peacemakers, for they shall be called sons of God.'.split(' ')

describe('hint order', () => {
  it('goes first letter, first word, a random word inside, then the rest from the start', () => {
    const plan = hintPlan(words, 'seed')
    expect(plan[0]).toEqual({ index: 0, reveal: 'letter' })
    expect(plan[1]).toEqual({ index: 0, reveal: 'full' })
    expect(plan[2].reveal).toBe('full')
    expect(plan[2].index).toBeGreaterThan(0)
    const afterRandom = plan.slice(3).map((p) => p.index)
    expect([...afterRandom]).toEqual([...afterRandom].sort((a, b) => a - b)) // from the start
    expect(afterRandom).not.toContain(plan[2].index)
    expect(new Set(plan.slice(1).map((p) => p.index)).size).toBe(plan.length - 1) // each word once
  })
  it('the random word is stable for a seed, and prefers longer words', () => {
    expect(hintPlan(words, 'a')[2]).toEqual(hintPlan(words, 'a')[2])
    for (const seed of ['a', 'b', 'c', 'd', 'e', 'f']) {
      expect(words[hintPlan(words, seed)[2].index].replace(/\W/g, '').length).toBeGreaterThanOrEqual(4)
    }
  })
  it('copes with a one-word verse and with nothing', () => {
    expect(hintPlan(['Amen.'], 's')).toEqual([{ index: 0, reveal: 'letter' }, { index: 0, reveal: 'full' }])
    expect(hintPlan([], 's')).toEqual([])
    expect(hintPlan(['—', 'Amen'], 's')[0].index).toBe(1) // skips punctuation-only tokens
  })
  it('counts the hints available', () => expect(maxHints(words, 's')).toBe(words.length + 1))
})

describe('what is showing', () => {
  it('nothing, then a letter, then the word, then a random one', () => {
    expect(revealedAfter(words, 's', 0).every((r) => r === 'hidden')).toBe(true)
    expect(revealedAfter(words, 's', 1)[0]).toBe('letter')
    expect(revealedAfter(words, 's', 2)[0]).toBe('full')
    const three = revealedAfter(words, 's', 3)
    expect(three.filter((r) => r === 'full')).toHaveLength(2)
  })
  it('masks letters and keeps punctuation', () => {
    expect(maskedWord('peacemakers,', 'hidden')).toBe('___________,')
    expect(maskedWord('peacemakers,', 'letter')).toBe('p__________,')
    expect(maskedWord('“Blessed', 'letter')).toBe('“B______')
    expect(maskedWord('God.', 'full')).toBe('God.')
  })
})

describe('points', () => {
  it('three hints are free, then each costs points', () => {
    expect(FREE_HINTS).toBe(3)
    expect([0, 3].map(hintPenalty)).toEqual([0, 0])
    expect(extraHints(5)).toBe(2)
    expect(hintPenalty(5)).toBeCloseTo(2 * HINT_COST)
  })
  it('never below zero', () => {
    expect(scoreWithHints(1, 3)).toBe(1)
    expect(scoreWithHints(1, 4)).toBeCloseTo(1 - HINT_COST)
    expect(scoreWithHints(0.2, 20)).toBe(0)
  })
})
