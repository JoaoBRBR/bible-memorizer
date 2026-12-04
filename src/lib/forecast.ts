import { useEffect } from 'react'

export interface DayDue { key: string; ms: number; count: number; today: boolean }

const startOfDay = (d: Date, plus = 0) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + plus).getTime()

/**
 * How many verses fall due on each of the next `days` days, starting today. Verses already overdue
 * count as today (that is when you will review them).
 */
export function dueForecast(dueTimes: number[], now: Date = new Date(), days = 7): DayDue[] {
  const out: DayDue[] = Array.from({ length: days }, (_, i) => {
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i, 12)
    return { key: `${day.getFullYear()}-${day.getMonth() + 1}-${day.getDate()}`, ms: day.getTime(), count: 0, today: i === 0 }
  })
  const edges = out.map((_, i) => startOfDay(now, i + 1)) // end of each day
  for (const t of dueTimes) {
    const i = edges.findIndex((end) => t < end)
    if (i >= 0) out[i].count++ // first day whose end is after the due time; overdue ones land on today
  }
  return out
}

/** Show a number on the app icon (installed app, where the phone allows it); clear it at zero. */
export function useAppBadge(count: number | undefined) {
  useEffect(() => {
    if (count === undefined) return
    const nav = navigator as Navigator & { setAppBadge?: (n?: number) => Promise<void>; clearAppBadge?: () => Promise<void> }
    try {
      if (count > 0) void nav.setAppBadge?.(count).catch(() => undefined)
      else void nav.clearAppBadge?.().catch(() => undefined)
    } catch { /* not supported */ }
  }, [count])
}
