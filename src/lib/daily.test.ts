import { describe, expect, it } from 'vitest'
import { countToday, justReachedGoal } from './daily'

const at = (d: number, h: number) => new Date(2026, 10, d, h).getTime()

describe('daily goal', () => {
  it('counts only the games of today (local day)', () => {
    const now = new Date(2026, 10, 27, 15)
    expect(countToday([at(26, 23), at(27, 0), at(27, 9), at(27, 14), at(28, 1)], now)).toBe(3)
    expect(countToday([], now)).toBe(0)
  })
  it('stops exactly once, when the goal is completed', () => {
    expect([4, 5, 6].map((n) => justReachedGoal(n, 5))).toEqual([false, true, false])
  })
})
