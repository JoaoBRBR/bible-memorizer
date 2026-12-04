/** A calendar day in the user's local time, as "YYYY-MM-DD". */
export function dayKey(ms: number): string {
  const d = new Date(ms)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** Whole-day number of a "YYYY-MM-DD" key, so consecutive days differ by exactly 1 (DST-safe). */
export const dayNumber = (key: string) => {
  const [y, m, d] = key.split('-').map(Number)
  return Math.round(Date.UTC(y, m - 1, d) / 86400000)
}

export interface WeekDay { key: string; ms: number; done: boolean; today: boolean; /** The daily goal was reached that day. */ goal: boolean }
export interface Streak {
  /** Consecutive practice days up to today (or up to yesterday while today is still open). */
  current: number
  longest: number
  practicedToday: boolean
  /** The last 7 days, oldest first, ending today. */
  week: WeekDay[]
  /** Days in a row on which the daily goal was reached. */
  goalStreak: { current: number; longest: number; reachedToday: boolean }
}

/** Consecutive days with the goal reached, from a list of day keys. Alive through today, like the main streak. */
export function computeGoalStreak(goalKeys: Iterable<string>, now: Date = new Date()) {
  const nums = new Set([...goalKeys].map(dayNumber))
  const todayKey = dayKey(now.getTime())
  const reachedToday = nums.has(dayNumber(todayKey))
  let cursor = dayNumber(todayKey) - (reachedToday ? 0 : 1)
  let current = 0
  while (nums.has(cursor)) { current++; cursor-- }
  const sorted = [...nums].sort((a, b) => a - b)
  let longest = 0
  let run = 0
  sorted.forEach((n, i) => { run = i > 0 && n === sorted[i - 1] + 1 ? run + 1 : 1; longest = Math.max(longest, run) })
  return { current, longest, reachedToday }
}

/** Streak from the timestamps of every game played; `goalKeys` are the days on which the daily goal was reached. */
export function computeStreak(times: number[], now: Date = new Date(), goalKeys: Iterable<string> = []): Streak {
  const days = new Set(times.map(dayKey))
  const todayKey = dayKey(now.getTime())
  const today = dayNumber(todayKey)
  const nums = new Set([...days].map(dayNumber))

  const practicedToday = days.has(todayKey)
  // The streak stays alive through today: if you haven't played yet, count back from yesterday.
  let cursor = practicedToday ? today : today - 1
  let current = 0
  while (nums.has(cursor)) { current++; cursor-- }

  const sorted = [...nums].sort((a, b) => a - b)
  let longest = 0
  let run = 0
  sorted.forEach((n, i) => {
    run = i > 0 && n === sorted[i - 1] + 1 ? run + 1 : 1
    longest = Math.max(longest, run)
  })

  const goalSet = new Set(goalKeys)
  const week: WeekDay[] = []
  for (let back = 6; back >= 0; back--) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - back, 12)
    const key = dayKey(d.getTime())
    week.push({ key, ms: d.getTime(), done: days.has(key), today: back === 0, goal: goalSet.has(key) })
  }
  return { current, longest, practicedToday, week, goalStreak: computeGoalStreak(goalSet, now) }
}
