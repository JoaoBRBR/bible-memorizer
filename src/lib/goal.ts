import { useLiveQuery } from 'dexie-react-hooks'
import { useSettings } from '../store'
import { db } from './db'
import { dayKey } from './streak'

/** Rows whose id starts with this are bookkeeping, not days. */
const META = '__'
const BACKFILL_MARK = '__backfilled__'

let paused = false
/** Importing a backup adds many attempts at once: don't record goal days for them. */
export const pauseGoalTracking = (on: boolean) => { paused = on }

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()

/**
 * If today's games have reached the daily goal, remember it, together with the goal that applied.
 * Safe to call any number of times: a day is written once, so changing the goal later never rewrites it.
 */
export async function noteGoalReached(now: Date = new Date()): Promise<boolean> {
  if (paused) return false
  const goal = useSettings.getState().dailyGoal
  const key = dayKey(now.getTime())
  if (await db.goalDays.get(key)) return false
  const count = await db.attempts.where('at').aboveOrEqual(startOfDay(now)).count()
  if (count < goal) return false
  await db.goalDays.put({ id: key, goal, count, at: now.getTime() })
  return true
}

/**
 * Once: mark the earlier days that already met the goal, judged by today's goal setting (the best we can
 * do for games played before this existed). After that only `noteGoalReached` adds days.
 */
export async function backfillGoalDays(now: Date = new Date()): Promise<number> {
  if (await db.goalDays.get(BACKFILL_MARK)) return 0
  const goal = useSettings.getState().dailyGoal
  const today = dayKey(now.getTime())
  const perDay = new Map<string, { count: number; last: number }>()
  for (const at of (await db.attempts.orderBy('at').keys()) as number[]) {
    const key = dayKey(at)
    const row = perDay.get(key) ?? { count: 0, last: 0 }
    perDay.set(key, { count: row.count + 1, last: Math.max(row.last, at) })
  }
  const rows = [...perDay].filter(([key, r]) => key !== today && r.count >= goal)
    .map(([key, r]) => ({ id: key, goal, count: r.count, at: r.last, backfilled: true }))
  await db.goalDays.bulkPut(rows)
  await db.goalDays.put({ id: BACKFILL_MARK, goal, count: 0, at: now.getTime() })
  return rows.length
}

let installed = false
/** Watch new games: when one completes the daily goal, record the day. Call once at startup. */
export function installGoalTracking() {
  if (installed) return
  installed = true
  db.attempts.hook('creating', function () {
    // Wait for this write to finish; a timer also keeps us out of the transaction that is adding it.
    this.onsuccess = () => { setTimeout(() => { void noteGoalReached() }, 30) }
  })
}

/** The days the goal was reached, as day keys. `undefined` while loading. */
export const useGoalDays = () =>
  useLiveQuery(async () => (await db.goalDays.toArray()).filter((d) => !d.id.startsWith(META)).map((d) => d.id))
