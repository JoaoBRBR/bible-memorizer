import { hash01, isScorable } from './fade'

/** Hints that cost nothing. Needing more than this means you didn't really know the verse. */
export const FREE_HINTS = 3
/** Each hint after the free ones takes this much off the verse's score. */
export const HINT_COST = 0.15

export type Reveal = 'hidden' | 'letter' | 'full'

/**
 * The order in which a verse gives itself away: the first letter, the whole first word, one random
 * word from inside, then the following words from the start, one at a time.
 * Returns word indices with how much of each gets revealed. `seed` makes the random word stable.
 */
export function hintPlan(words: string[], seed: string): { index: number; reveal: Exclude<Reveal, 'hidden'> }[] {
  const real = words.map((w, i) => ({ w, i })).filter((x) => isScorable(x.w))
  if (!real.length) return []
  const first = real[0].i
  const plan: { index: number; reveal: 'letter' | 'full' }[] = [{ index: first, reveal: 'letter' }, { index: first, reveal: 'full' }]
  // The random word: from the rest of the verse, preferring longer (more telling) words.
  const rest = real.slice(1)
  if (rest.length) {
    const long = rest.filter((x) => x.w.replace(/[^\p{L}\p{N}]/gu, '').length >= 4)
    const pool = long.length ? long : rest
    const pick = pool[Math.floor(hash01(`${seed}:random`) * pool.length)]
    plan.push({ index: pick.i, reveal: 'full' })
    for (const x of rest) if (x.i !== pick.i) plan.push({ index: x.i, reveal: 'full' })
  }
  return plan
}

/** How much of each word is showing after `used` hints. */
export function revealedAfter(words: string[], seed: string, used: number): Reveal[] {
  const state: Reveal[] = words.map(() => 'hidden')
  for (const step of hintPlan(words, seed).slice(0, Math.max(0, used))) state[step.index] = step.reveal
  return state
}

/** The word as shown: hidden letters become "_", punctuation stays. */
export function maskedWord(word: string, reveal: Reveal): string {
  if (reveal === 'full') return word
  let seenLetter = false
  return [...word].map((ch) => {
    if (!/[\p{L}\p{N}]/u.test(ch)) return ch
    if (reveal === 'letter' && !seenLetter) { seenLetter = true; return ch }
    seenLetter = true
    return '_'
  }).join('')
}

export const extraHints = (used: number) => Math.max(0, used - FREE_HINTS)
export const hintPenalty = (used: number) => extraHints(used) * HINT_COST

/** Score of an answer after hints (never below 0). */
export const scoreWithHints = (accuracy: number, used: number) => Math.max(0, accuracy - hintPenalty(used))

/** Most hints that can still reveal something. */
export const maxHints = (words: string[], seed: string) => hintPlan(words, seed).length
