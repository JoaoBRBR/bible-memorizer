import { describe, expect, it } from 'vitest'
import type { Attempt } from './db'
import { MAX_MS_PER_UNIT, judgePace, msPerUnit, paceHistory } from './pace'

const att = (o: Partial<Attempt>): Attempt => ({
  id: String(Math.random()), memoryId: 'm', chunkId: 'c', game: 'order', accuracy: 1, wpm: 0, durationMs: 10000, hinted: false, at: 0, words: 10, ...o,
})

describe('msPerUnit', () => {
  it('divides time by words', () => expect(msPerUnit(30000, 10)).toBe(3000))
  it('is null when it cannot be measured', () => {
    expect(msPerUnit(0, 10)).toBeNull()
    expect(msPerUnit(5000, 0)).toBeNull()
  })
  it('ignores long pauses', () => expect(msPerUnit(10 * 60_000, 10)).toBe(MAX_MS_PER_UNIT))
})

describe('judgePace', () => {
  const usual = [3000, 3200, 2800, 3100]
  it('needs enough history', () => expect(judgePace([3000, 3000], 9000)).toBeNull())
  it('needs a measurable current game', () => expect(judgePace(usual, null)).toBeNull())
  it('says slower, faster or steady against your own median', () => {
    expect(judgePace(usual, 5000)).toBe('slower')
    expect(judgePace(usual, 2000)).toBe('faster')
    expect(judgePace(usual, 3300)).toBe('steady')
  })
  it('one old slow game does not drag the median', () => expect(judgePace([3000, 3000, 3000, 15000], 3100)).toBe('steady'))
})

describe('paceHistory', () => {
  it('takes earlier games of the same kind, newest first, skipping unmeasurable ones', () => {
    const rows = [
      att({ at: 100, durationMs: 20000 }),
      att({ at: 200, durationMs: 40000 }),
      att({ at: 300, game: 'type' }), // other game
      att({ at: 400, words: undefined }), // old attempt without word count
      att({ at: 900 }), // the current game: started at 800
    ]
    expect(paceHistory(rows, 'order', 800)).toEqual([4000, 2000])
  })
  it('keeps at most `limit` games', () => {
    const rows = Array.from({ length: 12 }, (_, i) => att({ at: i }))
    expect(paceHistory(rows, 'order', 100, 5)).toHaveLength(5)
  })
})
