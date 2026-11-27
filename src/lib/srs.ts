import { createEmptyCard, fsrs, generatorParameters, Rating, type Card, type Grade } from 'ts-fsrs'

/**
 * How strongly a game tests memory. Recognition (tapping words in order) is the weakest,
 * cued recall (letters or fading words are visible) is in the middle, free recall is the strongest.
 * A weak test can't earn a top rating, so easy games never inflate your schedule.
 */
export type Tier = 1 | 2 | 3

// No same-day learning steps: the games themselves provide the repetition within a session.
const scheduler = fsrs(generatorParameters({ enable_short_term: false, enable_fuzz: true, maximum_interval: 365 }))

const RANK: Record<Grade, number> = { [Rating.Again]: 1, [Rating.Hard]: 2, [Rating.Good]: 3, [Rating.Easy]: 4 }
const GRADE_BY_RANK: Grade[] = [Rating.Again, Rating.Again, Rating.Hard, Rating.Good, Rating.Easy]
const MAX_RANK_BY_TIER: Record<Tier, number> = { 1: 2, 2: 3, 3: 4 } // tier 1 -> Hard, 2 -> Good, 3 -> Easy

/** Turn a 0..1 game score into an FSRS rating, capped by how demanding the game was. */
export function ratingFor(score: number, tier: Tier): Grade {
  const raw = score < 0.5 ? 1 : score < 0.75 ? 2 : score < 0.95 ? 3 : 4
  return GRADE_BY_RANK[Math.min(raw, MAX_RANK_BY_TIER[tier])]
}

export const newCard = (now: Date): Card => createEmptyCard(now)

/** Apply a review and return the updated card. */
export function reviewCard(card: Card | null, grade: Grade, now: Date): Card {
  return scheduler.next(card ?? createEmptyCard(now), now, grade).card
}

/** Probability (0..1) of still remembering, right now. */
export function retrievability(card: Card, now: Date): number {
  if (!card.last_review) return 0
  return Math.min(1, Math.max(0, scheduler.get_retrievability(card, now, false)))
}

/** Stability (days) at which a verse counts as fully learned. Tweak here. */
export const MASTERED_STABILITY_DAYS = 30

/** 0..1: how well a verse is known. Grows with stability, and shrinks as the due date passes. */
export function mastery(card: Card | null | undefined, now: Date): number {
  if (!card || !card.last_review) return 0
  const growth = Math.min(1, Math.log1p(card.stability) / Math.log1p(MASTERED_STABILITY_DAYS))
  return growth * retrievability(card, now)
}

export const isDue = (card: Card, now: Date) => card.due.getTime() <= now.getTime()

export { Rating }
export type { Card, Grade }
