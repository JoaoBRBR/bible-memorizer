import { create } from 'zustand'
import type { Attempt } from './db'

/** Pauses (a phone put down mid-game) must not count as slowness: no word is worth more than this. */
export const MAX_MS_PER_UNIT = 20000

/** Prior games needed on this chunk before we dare compare your speed with your own. */
export const MIN_HISTORY = 3
export const SLOWER_THAN = 1.4 // more than 40% slower than your usual
export const FASTER_THAN = 0.75 // more than 25% faster

export type Pace = 'faster' | 'steady' | 'slower'

/** Milliseconds per word (or per gap, for word order), or null if it can't be measured. */
export function msPerUnit(durationMs: number, units: number): number | null {
  if (!(durationMs > 0) || !(units > 0)) return null
  return Math.min(durationMs / units, MAX_MS_PER_UNIT)
}

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b)
  const m = Math.floor(s.length / 2)
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}

/** Compare this game's speed with your recent games of the same kind on the same chunk. */
export function judgePace(history: number[], current: number | null): Pace | null {
  if (current === null || history.length < MIN_HISTORY) return null
  const usual = median(history)
  if (current > usual * SLOWER_THAN) return 'slower'
  if (current < usual * FASTER_THAN) return 'faster'
  return 'steady'
}

/**
 * Speeds (ms per word) of earlier games of this kind on this chunk. Only games that ended before
 * the current one started count, so it doesn't matter whether the attempt was saved yet.
 */
export function paceHistory(attempts: Attempt[], game: Attempt['game'], runStartMs: number, limit = 8): number[] {
  return attempts
    .filter((a) => a.game === game && a.at <= runStartMs)
    .sort((a, b) => b.at - a.at)
    .flatMap((a) => { const v = msPerUnit(a.durationMs, a.words ?? 0); return v === null ? [] : [v] })
    .slice(0, limit)
}

/** What to tell the player about the game they just finished. */
export const usePace = create<{ pace: Pace | null; set: (p: Pace | null) => void }>((set) => ({ pace: null, set: (pace) => set({ pace }) }))
