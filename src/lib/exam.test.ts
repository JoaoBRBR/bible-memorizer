import { describe, expect, it } from 'vitest'
import type { Chunk } from './db'
import { EXAM_PASS, REEXAM_DAYS, canTakeExam, examOutcome, examStatus, examUnlocked, gradeAnswer, lettersAccuracy, pickSpots } from './exam'

const seg = (id: string, text = `verse ${id}`) => ({ id, kind: 'bible' as const, bookId: 'MAT', chapter: 5, verse: Number(id.replace(/\D/g, '')) || 1, text, original: text })
const chunk = (id: string, n: number): Chunk => ({ id, title: id, segments: Array.from({ length: n }, (_, i) => seg(`${id}${i + 1}`)) })
const DAY = 86_400_000

describe('pickSpots', () => {
  const chunks = [chunk('a', 5), chunk('b', 5), chunk('c', 5)]
  it('picks the requested number of different verses, in reading order', () => {
    const spots = pickSpots(chunks, 5, () => 0.3)
    expect(spots).toHaveLength(5)
    expect(new Set(spots.map((s) => s.seg.id)).size).toBe(5)
    const all = chunks.flatMap((c) => c.segments.map((s) => s.id))
    const idx = spots.map((s) => all.indexOf(s.seg.id))
    expect([...idx]).toEqual([...idx].sort((a, b) => a - b))
  })
  it('spreads over the chunks instead of clustering', () => {
    for (let k = 0; k < 20; k++) {
      const used = new Set(pickSpots(chunks, 3, Math.random).map((s) => s.chunkId))
      expect(used.size).toBe(3)
    }
  })
  it('asks everything when the memory is small', () => {
    expect(pickSpots([chunk('a', 2)], 5)).toHaveLength(2)
    expect(pickSpots([], 5)).toEqual([])
  })
})

describe('grading', () => {
  const text = 'Blessed are the poor in spirit'
  it('full: typed words', () => {
    expect(gradeAnswer('full', text, 'blessed are the poor in spirit')).toBe(1)
    expect(gradeAnswer('full', text, 'blessed are the')).toBeLessThan(0.9)
  })
  it('letters: initials, ignoring spaces, case and punctuation', () => {
    expect(lettersAccuracy(text, 'b a t p i s')).toBe(1)
    expect(lettersAccuracy(text, 'BATPIS')).toBe(1)
    expect(lettersAccuracy(text, 'batpis')).toBe(1)
    expect(lettersAccuracy(text, 'batpix')).toBeCloseTo(5 / 6)
    expect(lettersAccuracy(text, '')).toBe(0)
  })
  it('letters: hyphenated words count as separate words', () => {
    expect(lettersAccuracy('Bem-aventurados os pobres', 'baop')).toBe(1)
  })
})

describe('examOutcome', () => {
  it('passes only when both parts reach 90%', () => {
    expect(examOutcome([{ score: 1, words: 50 }], [{ score: 0.95, words: 500 }]).passed).toBe(true)
    expect(examOutcome([{ score: 0.8, words: 50 }], [{ score: 1, words: 500 }]).passed).toBe(false) // verses weak
    expect(examOutcome([{ score: 1, words: 50 }], [{ score: 0.85, words: 500 }]).passed).toBe(false) // flow weak
    expect(examOutcome([{ score: EXAM_PASS, words: 5 }], [{ score: EXAM_PASS, words: 5 }]).passed).toBe(true)
  })
  it('weights by words', () => {
    expect(examOutcome([{ score: 1, words: 10 }, { score: 0, words: 10 }], [{ score: 1, words: 1 }]).spotScore).toBe(0.5)
  })
})

describe('status and availability', () => {
  const now = new Date(2026, 10, 28, 12).getTime()
  const pass = (daysAgo: number) => ({ at: now - daysAgo * DAY, passed: true, mode: 'full' as const, score: 0.95 })
  it('none until passed', () => {
    expect(examStatus([], now)).toEqual({ state: 'none', triedToday: false })
    expect(examStatus([{ at: now - 3 * DAY, passed: false, mode: 'full', score: 0.5 }], now).state).toBe('none')
  })
  it('a first pass lasts 30 days, then a re-test is due; each pass lasts longer', () => {
    expect(examStatus([pass(10)], now).state).toBe('passed')
    expect(examStatus([pass(31)], now).state).toBe('due')
    const second = examStatus([pass(100), pass(10)], now)
    expect(second.state).toBe('passed')
    if (second.state === 'passed') expect(second.dueAt).toBe(now - 10 * DAY + REEXAM_DAYS[1] * DAY)
    expect(examStatus([pass(100), pass(95)], now).state).toBe('due')
  })
  it('knows about an attempt today', () => {
    expect(examStatus([{ at: now - 3600_000, passed: false, mode: 'full', score: 0.4 }], now).triedToday).toBe(true)
  })
  it('opens when every chunk is cleared', () => {
    expect(examUnlocked([true, true])).toBe(true)
    expect(examUnlocked([true, false])).toBe(false)
    expect(examUnlocked([])).toBe(false)
  })
  it('can be taken once a day, when never passed or due', () => {
    const none = examStatus([], now)
    expect(canTakeExam(true, none)).toBe(true)
    expect(canTakeExam(false, none)).toBe(false)
    expect(canTakeExam(true, { ...none, triedToday: true })).toBe(false)
    expect(canTakeExam(true, examStatus([pass(10)], now))).toBe(false)
    expect(canTakeExam(true, examStatus([pass(40)], now))).toBe(true)
  })
})
