import { describe, expect, it } from 'vitest'
import { blurPlan, blurScore, cardScore } from './verseGames'

describe('blurPlan', () => {
  it('starts with a couple of words, only ever hides more, and ends with every word', () => {
    for (const n of [1, 2, 3, 5, 8, 12, 20, 45]) {
      const plan = blurPlan(n)
      expect(plan[plan.length - 1]).toBe(n)
      expect(plan[0]).toBeLessThanOrEqual(n < 4 ? 1 : 3)
      expect(plan[0]).toBeGreaterThanOrEqual(1)
      plan.slice(1).forEach((c, i) => expect(c).toBeGreaterThan(plan[i]))
    }
  })
  it('starts at two or three words for a normal verse', () => {
    expect(blurPlan(8)[0]).toBe(2)
    expect(blurPlan(20)[0]).toBe(3)
  })
  it('handles nothing to blur', () => expect(blurPlan(0)).toEqual([]))
})

describe('scores', () => {
  it('blur drops with every miss and never below 0', () => {
    expect(blurScore(0, 7)).toBe(1)
    expect(blurScore(7, 7)).toBe(0)
    expect(blurScore(20, 7)).toBe(0)
    expect(blurScore(0, 7, true)).toBe(0)
  })
  it('card by card rewards first-try recall', () => {
    expect([cardScore(0, false), cardScore(2, false), cardScore(1, true)]).toEqual([1, 0.7, 0.2])
  })
})
