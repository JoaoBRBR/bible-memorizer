import { isScorable } from './fade'
import type { TFn } from './lang'
import { orderLevelLabel, pickDecoys, shuffle } from './order'
import { normalize } from './typing'

/** "Pick the word": the same gaps as word order, but each gap offers only a few words to choose from. */
export const CHOOSE_MAX = 4 // levels 0..4: the gap plan of word order up to whole verses

/** How many words are offered for a gap: 4, and 5 once the gaps are most of the verse. */
export const chooseOptionCount = (level: number) => (level >= 3 ? 5 : 4)

/** The word without the punctuation around it, so an option does not give away where it goes. */
export const bare = (word: string) => word.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '')

/**
 * The words offered for a gap: the right one and (total - 1) wrong ones, shuffled. Wrong words come from
 * elsewhere in the memory and are never in this verse. If the memory is too small for that, other words
 * of the same verse fill in (still wrong for this gap, since they are different from the right word).
 */
export function chooseOptions(correct: string, verseWords: string[], pool: string[], total: number, rng: () => number = Math.random): string[] {
  const need = Math.max(1, total - 1)
  const right = bare(correct)
  const decoys = pickDecoys(pool.map(bare), verseWords.map(bare), need, rng)
  const seen = new Set([normalize(right), ...decoys.map(normalize)])
  if (decoys.length < need) {
    const extras: string[] = []
    for (const w of verseWords.map(bare)) {
      const n = normalize(w)
      if (!isScorable(w) || seen.has(n)) continue
      seen.add(n)
      extras.push(w)
    }
    decoys.push(...shuffle(extras, rng).slice(0, need - decoys.length))
  }
  return shuffle([right, ...decoys], rng)
}

/** Share of the gaps got right on the first tap (a hint or Show counts for nothing). */
export const chooseScore = (firstTry: number, gaps: number, shown: boolean) =>
  shown || gaps <= 0 ? 0 : Math.min(1, Math.max(0, firstTry / gaps))

export const chooseLevelLabel = (level: number, t: TFn) => (level >= 4 ? t('whole verses') : orderLevelLabel(level, t))
