import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from './db'
import { afterOrderVerse, markedIndices, saveMarks, scorableWords, toggleMark } from './marks'
import { pickVerseGaps } from './order'

describe('marks', () => {
  it('splits a verse into the words games use', () => {
    expect(scorableWords('Blessed — are the meek')).toEqual(['Blessed', 'are', 'the', 'meek'])
  })
  it('toggles a mark on and off, keeping order', () => {
    const a = toggleMark(toggleMark([], 3), 1)
    expect(a.map((w) => w.i)).toEqual([1, 3])
    expect(toggleMark(a, 1).map((w) => w.i)).toEqual([3])
  })
  it('a perfect verse brings a marked gap closer to being forgiven, and then drops it', () => {
    let w = [{ i: 2, ok: 0 }, { i: 5, ok: 0 }]
    w = afterOrderVerse(w, [2, 3], true)
    expect(w).toEqual([{ i: 2, ok: 1 }, { i: 5, ok: 0 }]) // 5 was not a gap: untouched
    w = afterOrderVerse(w, [2], true)
    expect(w).toEqual([{ i: 5, ok: 0 }])
  })
  it('a mistake starts the count over', () => {
    expect(afterOrderVerse([{ i: 2, ok: 1 }], [2], false)).toEqual([{ i: 2, ok: 0 }])
  })
  it('marked words become gaps first', () => {
    const words = 'a b c d e f g h'.split(' ')
    expect(pickVerseGaps(words, 2, 'x', [5, 7])).toEqual([5, 7])
    expect(pickVerseGaps(words, 3, 'x', [5])).toContain(5)
    expect(pickVerseGaps(words, 3, 'x')).toHaveLength(3)
  })
})

describe('saveMarks', () => {
  beforeEach(() => db.marks.clear())
  it('saves, lists, and removes when empty', async () => {
    await saveMarks('m', 's', [{ i: 1, ok: 0 }])
    expect(markedIndices(await db.marks.get('s'))).toEqual([1])
    await saveMarks('m', 's', [])
    expect(await db.marks.get('s')).toBeUndefined()
  })
})
