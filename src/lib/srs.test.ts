import { describe, expect, it } from 'vitest'
import { Rating } from 'ts-fsrs'
import { MASTERED_STABILITY_DAYS, isDue, mastery, newCard, ratingFor, retrievability, reviewCard } from './srs'

const t0 = new Date('2026-01-01T09:00:00Z')
const days = (d: number) => new Date(t0.getTime() + d * 86400000)

describe('ratingFor', () => {
  it('maps scores to ratings in the strongest tier', () => {
    expect(ratingFor(0.2, 3)).toBe(Rating.Again)
    expect(ratingFor(0.6, 3)).toBe(Rating.Hard)
    expect(ratingFor(0.9, 3)).toBe(Rating.Good)
    expect(ratingFor(1, 3)).toBe(Rating.Easy)
  })
  it('caps the rating for weaker tests', () => {
    expect(ratingFor(1, 2)).toBe(Rating.Good)
    expect(ratingFor(1, 1)).toBe(Rating.Hard)
    expect(ratingFor(0.2, 1)).toBe(Rating.Again)
  })
})

describe('scheduling', () => {
  it('a new card is not reviewed and has zero mastery', () => {
    const c = newCard(t0)
    expect(mastery(c, t0)).toBe(0)
    expect(mastery(null, t0)).toBe(0)
    expect(retrievability(c, t0)).toBe(0)
  })
  it('a good review schedules it days ahead (no same-day steps)', () => {
    const c = reviewCard(null, Rating.Good, t0)
    expect(c.due.getTime()).toBeGreaterThan(days(0.9).getTime())
    expect(isDue(c, t0)).toBe(false)
    expect(isDue(c, days(30))).toBe(true)
  })
  it('stronger ratings give longer stability than weak ones', () => {
    const good = reviewCard(null, Rating.Good, t0)
    const again = reviewCard(null, Rating.Again, t0)
    expect(good.stability).toBeGreaterThan(again.stability)
  })
  it('repeated successful reviews grow stability and mastery', () => {
    let c = reviewCard(null, Rating.Good, t0)
    const m1 = mastery(c, t0)
    let when = c.due
    for (let i = 0; i < 4; i++) { c = reviewCard(c, Rating.Good, when); when = c.due }
    expect(c.stability).toBeGreaterThan(MASTERED_STABILITY_DAYS / 2)
    expect(mastery(c, c.last_review!)).toBeGreaterThan(m1)
    expect(mastery(c, c.last_review!)).toBeLessThanOrEqual(1)
  })
  it('mastery drops as time passes without review', () => {
    const c = reviewCard(null, Rating.Good, t0)
    expect(mastery(c, days(60))).toBeLessThan(mastery(c, t0))
  })
})
