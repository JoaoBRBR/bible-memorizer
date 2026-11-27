import { describe, expect, it } from 'vitest'
import { MARKED_CAP, RATE_SCORE, cueFor, newlyMarked, reciteScores } from './recite'
import { ratingFor } from './srs'

describe('cueFor', () => {
  const text = 'Blessed are the poor in spirit, for theirs is the kingdom'
  it('shows the first three words, then one, then nothing', () => {
    expect(cueFor(text, 0)).toBe('Blessed are the …')
    expect(cueFor(text, 1)).toBe('Blessed …')
    expect(cueFor(text, 2)).toBe('')
  })
  it('does not add dots to a verse shorter than the cue', () => {
    expect(cueFor('Jesus wept.', 0)).toBe('Jesus wept.')
  })
})

describe('self grading', () => {
  it('maps onto the scheduler ratings (free recall tier)', () => {
    expect([RATE_SCORE.missed, RATE_SCORE.hard, RATE_SCORE.good, RATE_SCORE.easy].map((s) => ratingFor(s, 3))).toEqual([1, 2, 3, 4])
  })
  it('newly marked words cap that verse only', () => {
    const out = reciteScores('easy', [{ id: 'a' }, { id: 'b' }], { b: 2 })
    expect(out).toEqual([{ segId: 'a', score: 1 }, { segId: 'b', score: MARKED_CAP }])
  })
  it('never raises a low grade', () => {
    expect(reciteScores('missed', [{ id: 'a' }], { a: 1 })[0].score).toBe(0)
  })
  it('counts only new marks', () => {
    expect(newlyMarked([{ i: 1, ok: 0 }], [{ i: 1, ok: 0 }, { i: 4, ok: 0 }])).toBe(1)
  })
})
