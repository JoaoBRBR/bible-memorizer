import { identityT, type TFn } from './lang'
import type { MarkedWord } from './marks'
import type { SegmentScore } from './segments'

export type RateKey = 'missed' | 'hard' | 'good' | 'easy'
export const RATE_KEYS: RateKey[] = ['missed', 'hard', 'good', 'easy']

/** Self-grade -> 0..1 score. The same scale the other games use, so the scheduler treats them alike. */
export const RATE_SCORE: Record<RateKey, number> = { missed: 0, hard: 0.55, good: 0.85, easy: 1 }

/** A verse where you marked new missed words can't score above this, whatever you rated the chunk. */
export const MARKED_CAP = 0.7

export const RECITE_MAX = 2
const CUE_WORDS = [3, 1, 0] as const

/** The prompt for a verse: its first words (levels 0 and 1) or nothing (level 2: just the reference). */
export function cueFor(text: string, level: number): string {
  const n = CUE_WORDS[Math.min(Math.max(level, 0), RECITE_MAX)]
  if (n === 0) return ''
  const words = text.split(/\s+/).filter(Boolean)
  return words.length <= n ? text : `${words.slice(0, n).join(' ')} …`
}

export const reciteLevelLabel = (level: number, t: TFn = identityT) =>
  level <= 0 ? t('first words') : level === 1 ? t('first word') : t('reference only')

/** Per-verse scores: the chunk's grade, lowered for verses where new words were marked. */
export function reciteScores(
  rate: RateKey,
  segments: { id: string }[],
  added: Record<string, number>, // verse id -> number of words newly marked as missed
): SegmentScore[] {
  const base = RATE_SCORE[rate]
  return segments.map((s) => ({ segId: s.id, score: (added[s.id] ?? 0) > 0 ? Math.min(base, MARKED_CAP) : base }))
}

/** Words marked now that were not marked before. */
export const newlyMarked = (before: MarkedWord[], after: MarkedWord[]) =>
  after.filter((w) => !before.some((b) => b.i === w.i)).length
