import { describe, expect, it } from 'vitest'
import { computeGoalStreak, computeStreak, dayKey } from './streak'

// Local-time helpers so the tests don't depend on the machine's timezone.
const at = (y: number, m: number, d: number, h = 12) => new Date(y, m - 1, d, h).getTime()
const NOW = new Date(2026, 10, 27, 15) // 27 Nov 2026, 15:00 local

describe('dayKey', () => {
  it('uses the local calendar day', () => {
    expect(dayKey(at(2026, 1, 5, 0))).toBe('2026-01-05')
    expect(dayKey(at(2026, 12, 31, 23))).toBe('2026-12-31')
  })
})

describe('computeStreak', () => {
  it('is zero with no history', () => {
    const s = computeStreak([], NOW)
    expect(s).toMatchObject({ current: 0, longest: 0, practicedToday: false })
    expect(s.week).toHaveLength(7)
    expect(s.week.every((d) => !d.done)).toBe(true)
  })
  it('counts consecutive days ending today', () => {
    const s = computeStreak([at(2026, 11, 25), at(2026, 11, 26), at(2026, 11, 27, 9)], NOW)
    expect(s).toMatchObject({ current: 3, practicedToday: true })
  })
  it('keeps the streak alive until the end of today if you only played up to yesterday', () => {
    const s = computeStreak([at(2026, 11, 25), at(2026, 11, 26)], NOW)
    expect(s).toMatchObject({ current: 2, practicedToday: false })
  })
  it('loses the streak after a missed day', () => {
    const s = computeStreak([at(2026, 11, 24), at(2026, 11, 25)], NOW)
    expect(s.current).toBe(0)
    expect(s.longest).toBe(2)
  })
  it('counts several games on one day once', () => {
    const s = computeStreak([at(2026, 11, 27, 8), at(2026, 11, 27, 9), at(2026, 11, 27, 22)], NOW)
    expect(s.current).toBe(1)
  })
  it('tracks the longest run, not only the current one', () => {
    const times = [1, 2, 3, 4, 5].map((d) => at(2026, 10, d)).concat([at(2026, 11, 27)])
    const s = computeStreak(times, NOW)
    expect(s.longest).toBe(5)
    expect(s.current).toBe(1)
  })
  it('handles streaks across month and year boundaries', () => {
    const now = new Date(2027, 0, 2, 10)
    const s = computeStreak([at(2026, 12, 30), at(2026, 12, 31), at(2027, 1, 1), at(2027, 1, 2)], now)
    expect(s.current).toBe(4)
  })
  it('is not confused by daylight-saving changes', () => {
    // a run over the spring DST change in many zones
    const now = new Date(2026, 3, 2, 10)
    const s = computeStreak([at(2026, 3, 28), at(2026, 3, 29), at(2026, 3, 30), at(2026, 3, 31), at(2026, 4, 1), at(2026, 4, 2)], now)
    expect(s.current).toBe(6)
  })
  it('lists the last 7 days oldest first, with today last and flagged', () => {
    const s = computeStreak([at(2026, 11, 27), at(2026, 11, 24)], NOW)
    expect(s.week.map((d) => d.key)).toEqual([
      '2026-11-21', '2026-11-22', '2026-11-23', '2026-11-24', '2026-11-25', '2026-11-26', '2026-11-27',
    ])
    expect(s.week.map((d) => d.done)).toEqual([false, false, false, true, false, false, true])
    expect(s.week.filter((d) => d.today)).toHaveLength(1)
    expect(s.week[6].today).toBe(true)
  })
})

describe('daily goal days', () => {
  const key = (d: number) => dayKey(at(2026, 11, d))
  it('marks the days of the week on which the goal was reached', () => {
    const s = computeStreak([at(2026, 11, 25), at(2026, 11, 26), at(2026, 11, 27)], NOW, [key(26), key(27)])
    expect(s.week.map((d) => d.goal)).toEqual([false, false, false, false, false, true, true])
    expect(s.week[4].done).toBe(true) // practised, but the goal was not reached that day
    expect(s.week[4].goal).toBe(false)
  })
  it('a goal day does not need to be a practice day of its own: it is just a marker', () => {
    expect(computeStreak([], NOW, [key(27)]).week[6].goal).toBe(true)
  })
  it('counts days in a row meeting the goal, separately from the practice streak', () => {
    const s = computeStreak([at(2026, 11, 24), at(2026, 11, 25), at(2026, 11, 26), at(2026, 11, 27)], NOW, [key(26), key(27)])
    expect(s.current).toBe(4)
    expect(s.goalStreak).toEqual({ current: 2, longest: 2, reachedToday: true })
  })
})

describe('computeGoalStreak', () => {
  const key = (d: number, m = 11) => dayKey(at(2026, m, d))
  it('is zero with no goal days', () => expect(computeGoalStreak([], NOW)).toEqual({ current: 0, longest: 0, reachedToday: false }))
  it('stays alive through today when yesterday met the goal', () => {
    expect(computeGoalStreak([key(25), key(26)], NOW)).toEqual({ current: 2, longest: 2, reachedToday: false })
  })
  it('breaks after a missed day, and remembers the longest run', () => {
    expect(computeGoalStreak([key(10), key(11), key(12), key(13), key(26), key(27)], NOW)).toEqual({ current: 2, longest: 4, reachedToday: true })
    expect(computeGoalStreak([key(10), key(11), key(24)], NOW).current).toBe(0)
  })
  it('works across a month boundary', () => {
    expect(computeGoalStreak([dayKey(at(2026, 10, 31)), key(1), key(2)], new Date(2026, 10, 2, 9)).current).toBe(3)
  })
})
