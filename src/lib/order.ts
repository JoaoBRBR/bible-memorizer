import { isScorable } from './fade'
import { normalize } from './typing'

/** Extra words mixed in at each level. */
export const DECOY_COUNTS = [0, 2, 4, 6] as const
export const ORDER_MAX = DECOY_COUNTS.length - 1

export const orderLevelLabel = (level: number) =>
  DECOY_COUNTS[level] === 0 ? 'only the right words' : `${DECOY_COUNTS[level]} extra words`

/** Fisher-Yates shuffle; returns a new array. */
export function shuffle<T>(items: readonly T[], rng: () => number = Math.random): T[] {
  const a = [...items]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

/** Shuffle, retrying (a few times) if the result is still the solved order. */
export function shuffleUnsolved<T>(items: readonly T[], isSolved: (a: T[]) => boolean, rng: () => number = Math.random): T[] {
  let a = shuffle(items, rng)
  for (let tries = 0; tries < 10 && items.length > 1 && isSolved(a); tries++) a = shuffle(items, rng)
  return a
}

/** Words from `pool` that are not in the verse (compared loosely), unique, up to `count`. */
export function pickDecoys(pool: string[], verseWords: string[], count: number, rng: () => number = Math.random): string[] {
  const seen = new Set(verseWords.map(normalize))
  const candidates: string[] = []
  for (const w of pool) {
    const n = normalize(w)
    if (!isScorable(w) || seen.has(n)) continue
    seen.add(n)
    candidates.push(w)
  }
  return shuffle(candidates, rng).slice(0, Math.max(0, count))
}

/** For each placed word: is it the right word for that position? (Case, accents, punctuation ignored.) */
export function markOrder(expected: string[], placed: string[]): boolean[] {
  return placed.map((w, i) => i < expected.length && normalize(w) === normalize(expected[i]))
}

export const isSolved = (marks: boolean[], expectedLength: number) =>
  marks.length === expectedLength && marks.every(Boolean)

/**
 * Share of words you earned: right on the FIRST full attempt, minus every hint used.
 * 0 if the answer was shown.
 */
export function verseScore(correctOnFirstCheck: number, total: number, shown: boolean, hints = 0): number {
  if (shown || total <= 0) return 0
  return Math.min(1, Math.max(0, (correctOnFirstCheck - hints) / total))
}

/** Run score: verses weighted by their word count. */
export function runScore(verses: { score: number; words: number }[]): number {
  const total = verses.reduce((n, v) => n + v.words, 0)
  return total ? verses.reduce((n, v) => n + v.score * v.words, 0) / total : 0
}
