import { describe, expect, it } from 'vitest'
import type { Attempt, CardRecord, MarkRecord, Memory } from './db'
import { reviewCard } from './srs'
import { Rating } from 'ts-fsrs'
import { RECENT_DAYS, SESSION_SIZE, WEAK_THRESHOLD, findWeakSpots, weakness } from './weakSpots'

const NOW = new Date('2026-12-04T12:00:00Z')
const DAY = 86_400_000
const seg = (id: string, verse: number) => ({ id, kind: 'bible' as const, bookId: 'PSA', chapter: 23, verse, text: `verse ${verse}`, original: `verse ${verse}` })
const memory = (id: string, ids: string[]): Memory => ({
  id, title: `Memory ${id}`, translationId: 'x', translationName: 'X', bookId: 'PSA', bookName: 'Salmos', createdAt: 0, updatedAt: 0,
  chunks: [{ id: `${id}-c`, title: 'C', segments: ids.map((s, i) => seg(s, i + 1)) }],
})
/** A card last reviewed `daysAgo` days ago with a Good rating (so it is due in a couple of days). */
const card = (segId: string, memoryId: string, daysAgo: number, rating: Rating.Good | Rating.Again = Rating.Good): CardRecord => {
  const when = new Date(NOW.getTime() - daysAgo * DAY)
  const c = reviewCard(null, rating, when)
  return { id: segId, memoryId, chunkId: `${memoryId}-c`, card: c, due: c.due.getTime(), updatedAt: when.getTime() }
}
const attempt = (weak: string[], daysAgo: number): Attempt => ({ id: `a${daysAgo}`, memoryId: 'm', chunkId: 'c', game: 'order', accuracy: 0.5, wpm: 0, durationMs: 1, hinted: true, weakSegments: weak, at: NOW.getTime() - daysAgo * DAY })
const marks = (id: string): MarkRecord => ({ id, memoryId: 'm', words: [{ i: 1, ok: 0 }], updatedAt: 0 })

describe('weakness', () => {
  it('grows as the chance of remembering fades', () => {
    const fresh = weakness(card('s', 'm', 0), false, false, NOW)
    const old = weakness(card('s', 'm', 30), false, false, NOW)
    expect(old).toBeGreaterThan(fresh)
    expect(fresh).toBeLessThan(WEAK_THRESHOLD)
  })
  it('recent help and marked words add to it', () => {
    const base = weakness(card('s', 'm', 0), false, false, NOW)
    expect(weakness(card('s', 'm', 0), true, false, NOW)).toBeCloseTo(base + 0.35)
    expect(weakness(card('s', 'm', 0), false, true, NOW)).toBeCloseTo(base + 0.25)
  })
  it('a verse forgotten for real (a lapse) counts more', () => {
    const again = card('s', 'm', 1, Rating.Again)
    expect(weakness(again, false, false, NOW)).toBeGreaterThan(weakness(card('s', 'm', 1), false, false, NOW))
  })
})

describe('findWeakSpots', () => {
  const memories = [memory('m1', ['a', 'b', 'c', 'd']), memory('m2', ['e', 'f'])]
  const input = (extra = {}) => ({
    memories,
    cards: [card('a', 'm1', 0), card('b', 'm1', 40), card('c', 'm1', 0), card('e', 'm2', 25)],
    attempts: [] as Attempt[], marks: [] as MarkRecord[], now: NOW, ...extra,
  })

  it('picks forgotten verses across memories, weakest first, and leaves out strong and new ones', () => {
    const ids = findWeakSpots(input()).map((w) => w.seg.id)
    expect(ids).toEqual(['b', 'e']) // 40 and 25 days old; a and c are fresh, d and f were never played
  })
  it('a verse that needed help in a recent game is weak even when the schedule says it is fine', () => {
    expect(findWeakSpots(input({ attempts: [attempt(['c'], 2)] })).map((w) => w.seg.id)).toContain('c')
  })
  it('help from long ago no longer counts', () => {
    expect(findWeakSpots(input({ attempts: [attempt(['c'], RECENT_DAYS + 3)] })).map((w) => w.seg.id)).not.toContain('c')
  })
  it('flagged verses count even without a schedule yet, new ones do not', () => {
    expect(findWeakSpots(input({ attempts: [attempt(['d'], 1)] })).map((w) => w.seg.id)).toContain('d')
    expect(findWeakSpots(input()).map((w) => w.seg.id)).not.toContain('f')
  })
  it('words marked as missed make a verse weak', () => {
    expect(findWeakSpots(input({ marks: [marks('a')] })).map((w) => w.seg.id)).not.toContain('a') // 0.25 alone is not enough
    expect(findWeakSpots(input({ marks: [marks('a')], attempts: [attempt(['a'], 1)] })).map((w) => w.seg.id)).toContain('a')
  })
  it('limits the session and describes where each verse comes from', () => {
    const many = memory('m3', Array.from({ length: 30 }, (_, i) => `x${i}`))
    const cards = many.chunks[0].segments.map((s) => card(s.id, 'm3', 60))
    const list = findWeakSpots({ memories: [many], cards, attempts: [], marks: [], now: NOW })
    expect(list).toHaveLength(SESSION_SIZE)
    expect(list[0]).toMatchObject({ memoryId: 'm3', chunkId: 'm3-c', memoryTitle: 'Memory m3', bookName: 'Salmos' })
    expect(findWeakSpots({ memories: [many], cards, attempts: [], marks: [], now: NOW, limit: 3 })).toHaveLength(3)
  })
  it('nothing weak, nothing to fix', () => {
    expect(findWeakSpots({ memories, cards: [card('a', 'm1', 0)], attempts: [], marks: [], now: NOW })).toEqual([])
    expect(findWeakSpots({ memories: [], cards: [], attempts: [], marks: [], now: NOW })).toEqual([])
  })
})
