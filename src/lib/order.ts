import { hash01, isScorable } from './fade'
import { identityT, type TFn } from './lang'
import { normalize } from './typing'

/** Extra (wrong) words mixed into the bank at each level. Only the last two levels have any. */
export const DECOY_COUNTS = [0, 0, 0, 0, 2, 4] as const
export const ORDER_MAX = DECOY_COUNTS.length - 1

/**
 * How many words of EACH verse are gaps at each level: a few at the start, then more and more,
 * ending with whole verses. The other words are already in place.
 */
const GAP_PLAN: Array<{ count: number } | { fraction: number }> = [
  { count: 5 }, { count: 8 }, { fraction: 0.5 }, { fraction: 0.75 }, { fraction: 1 }, { fraction: 1 },
]

/** Gap words in a verse of `words` words. Never decreases as the level rises, never exceeds the verse. */
export function orderGapCount(level: number, words: number): number {
  const top = Math.min(Math.max(level, 0), ORDER_MAX)
  let n = 0
  for (let i = 0; i <= top; i++) {
    const step = GAP_PLAN[i]
    const want = 'count' in step ? step.count : Math.ceil(words * step.fraction)
    n = Math.max(n, Math.min(words, want))
  }
  return n
}

/**
 * Which words of a verse are gaps (indices into `words`). Nested: raising `count` only ever adds
 * gaps, so a word that was a gap stays a gap at higher levels. Words in `focus` (ones the user
 * marked as missed) are always chosen first.
 */
export function pickVerseGaps(words: string[], count: number, seed: string, focus: number[] = []): number[] {
  const marked = new Set(focus)
  return words
    .map((w, wi) => ({ w, wi, rank: hash01(`${seed}:${wi}`) - (marked.has(wi) ? 2 : 0) }))
    .filter((x) => isScorable(x.w))
    .sort((a, b) => a.rank - b.rank || a.wi - b.wi)
    .slice(0, Math.max(0, count))
    .map((x) => x.wi)
    .sort((a, b) => a - b)
}

const LEVEL_LABELS = [
  '5 gaps per verse', '8 gaps per verse', 'half of each verse', 'most of each verse',
  'whole verses · 2 extra words', 'whole verses · 4 extra words',
] as const
export const orderLevelLabel = (level: number, t: TFn = identityT) => t(LEVEL_LABELS[Math.min(Math.max(level, 0), ORDER_MAX)])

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
