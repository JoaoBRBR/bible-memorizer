import { dayKey } from './streak'

export const GOAL_OPTIONS = [3, 5, 10, 20] as const
export const DEFAULT_GOAL = 5

/** Games played today (any game, coached or free), from the timestamps of every attempt. */
export function countToday(times: number[], now: Date = new Date()): number {
  const today = dayKey(now.getTime())
  return times.filter((ms) => dayKey(ms) === today).length
}

/** True right after the game that completes the goal (not for the extra games after it). */
export const justReachedGoal = (count: number, goal: number) => count === goal
