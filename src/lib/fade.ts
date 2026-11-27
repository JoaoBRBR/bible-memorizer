import { isClose, normalize } from './typing'

/**
 * Fraction of letters hidden INSIDE each gap word at each level (1 = a blank block).
 * Early levels leave clue letters, later levels leave nothing.
 */
export const LEVELS = [0.5, 0.6, 0.7, 0.8, 1, 1] as const
export const MAX_LEVEL = LEVELS.length - 1

/**
 * How many words are gaps at each level: a few at the start, then more and more, ending with all.
 * Fixed counts at the first levels, a share of the chunk after that.
 */
const GAP_PLAN: Array<{ count: number } | { fraction: number }> = [
  { count: 5 }, { count: 10 }, { fraction: 0.4 }, { fraction: 0.6 }, { fraction: 0.8 }, { fraction: 1 },
]

/** Number of gap words for a level in a chunk of `total` words. Never decreases as the level rises. */
export function gapCount(level: number, total: number): number {
  const top = Math.min(Math.max(level, 0), MAX_LEVEL)
  let n = 0
  for (let i = 0; i <= top; i++) {
    const step = GAP_PLAN[i]
    const want = 'count' in step ? step.count : Math.ceil(total * step.fraction)
    n = Math.max(n, Math.min(total, want))
  }
  return n
}

export function levelLabel(level: number, totalWords?: number): string {
  const l = Math.min(Math.max(level, 0), MAX_LEVEL)
  const help = LEVELS[l] >= 1 ? 'no clue letters' : 'clue letters shown'
  if (totalWords === undefined) return help
  const n = gapCount(l, totalWords)
  return n >= totalWords ? `all ${n} words · ${help}` : `${n} gap${n === 1 ? '' : 's'} · ${help}`
}

export type Variant = 'type' | 'letters'

/** Stable pseudo-random number in [0, 1) from a string (FNV-1a). */
export function hash01(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return (h >>> 0) / 4294967296
}

const LETTER = /[\p{L}\p{N}]/u

/**
 * Hide letters of a word with "_". Each letter has a fixed random rank (from `seed`), and a letter
 * is hidden when its rank is below the level's fraction, so raising the level only ever hides MORE
 * letters. Punctuation always stays visible.
 */
export function maskWord(word: string, level: number, seed: string): string {
  const fraction = LEVELS[Math.min(Math.max(level, 0), MAX_LEVEL)]
  return [...word]
    .map((ch, i) => (LETTER.test(ch) && hash01(`${seed}:${i}`) < fraction ? '_' : ch))
    .join('')
}

/** Does this token need to be typed? Pure punctuation (like a lone dash) does not. */
export const isScorable = (word: string) => normalize(word) !== ''

/** What the user must type: the whole word, or one letter per hyphenated part ("Bem-aventurados" -> "ba"). */
export function expectedFor(word: string, variant: Variant): string {
  if (variant === 'type') return normalize(word)
  return word.split(/[-–—]/).map(normalize).filter(Boolean).map((p) => p[0]).join('')
}

export type Judgement = 'match' | 'close' | 'wrong' | 'pending'

/** First-letters variant: judged on every keystroke. */
export function judgeLetters(word: string, typed: string): Judgement {
  const exp = expectedFor(word, 'letters')
  const t = normalize(typed)
  if (t === '') return 'pending'
  if (t === exp) return 'match'
  return exp.startsWith(t) ? 'pending' : 'wrong'
}

/** Words variant: an exact match is accepted at once; anything else is judged on submit (space/Enter). */
export function judgeWord(word: string, typed: string, submitted: boolean): Judgement {
  const exp = expectedFor(word, 'type')
  const t = normalize(typed)
  if (t === '') return 'pending'
  if (t === exp) return 'match'
  if (!submitted) return 'pending'
  // "bem aventurados" for "Bem-aventurados": a space inside a hyphenated word is not a submit.
  if (/[-–—]/.test(word) && exp.startsWith(t)) return 'pending'
  return isClose(exp, t) ? 'close' : 'wrong'
}

export interface WordResult { revealed: boolean; mistakes: number; close: boolean }
export const emptyResult = (): WordResult => ({ revealed: false, mistakes: 0, close: false })

/** 1 = first try, 0.5 = typo or needed retries, 0 = had to be shown. */
export function wordScore(r: WordResult): number {
  if (r.revealed) return 0
  return r.close || r.mistakes > 0 ? 0.5 : 1
}

export const LEVEL_UP_AT = 0.85
export const LEVEL_DOWN_BELOW = 0.5

/** Move up after a strong run, down after a weak one, otherwise stay. */
export function nextLevel(level: number, score: number, max: number = MAX_LEVEL): { level: number; change: 'up' | 'down' | 'same' } {
  if (score >= LEVEL_UP_AT && level < max) return { level: level + 1, change: 'up' }
  if (score < LEVEL_DOWN_BELOW && level > 0) return { level: level - 1, change: 'down' }
  return { level, change: 'same' }
}

/**
 * Choose which words are gaps. Gaps are spread across the verses (one per verse first, then a second
 * per verse, and so on) and nested: the gaps at a lower level are always still gaps at a higher one.
 * Returns keys "verseIndex:wordIndex".
 */
export function pickGaps(verses: string[][], count: number, seed: string): Set<string> {
  const entries: { key: string; round: number; rank: number }[] = []
  verses.forEach((words, vi) => {
    words
      .map((w, wi) => ({ w, wi, rank: hash01(`${seed}:${vi}:${wi}`) }))
      .filter((x) => isScorable(x.w))
      .sort((a, b) => a.rank - b.rank || a.wi - b.wi)
      .forEach((x, round) => entries.push({ key: `${vi}:${x.wi}`, round, rank: x.rank }))
  })
  entries.sort((a, b) => a.round - b.round || a.rank - b.rank || a.key.localeCompare(b.key))
  return new Set(entries.slice(0, Math.max(0, count)).map((e) => e.key))
}
