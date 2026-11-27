import { describe, expect, it } from 'vitest'
import type { Book } from './bible'
import { countInChapter, formatSelection, refOf } from './selection'

// 3 chapters of 4, 3 and 2 verses
const book: Book = { id: 'X', name: 'Book', chapters: [['a', 'b', 'c', 'd'], ['e', 'f', 'g'], ['h', 'i']] }
const all = (c: number) => book.chapters[c - 1].map((_, i) => refOf(c, i + 1))

describe('formatSelection', () => {
  it('is empty for no selection', () => expect(formatSelection(book, [])).toBe(''))
  it('single verse', () => expect(formatSelection(book, [refOf(2, 2)])).toBe('Book 2:2'))
  it('verse range in one chapter', () => expect(formatSelection(book, [refOf(1, 2), refOf(1, 3)])).toBe('Book 1:2–3'))
  it('whole chapter', () => expect(formatSelection(book, all(2))).toBe('Book 2'))
  it('several whole chapters merge', () => expect(formatSelection(book, [...all(1), ...all(2), ...all(3)])).toBe('Book 1–3'))
  it('range across a chapter boundary', () =>
    expect(formatSelection(book, [refOf(1, 3), refOf(1, 4), refOf(2, 1), refOf(2, 2)])).toBe('Book 1:3–2:2'))
  it('non-contiguous parts are listed', () =>
    expect(formatSelection(book, [refOf(1, 1), refOf(3, 2)])).toBe('Book 1:1, 3:2'))
  it('ignores order and duplicates', () =>
    expect(formatSelection(book, [refOf(1, 2), refOf(1, 1), refOf(1, 1)])).toBe('Book 1:1–2'))
})

describe('countInChapter', () => {
  it('counts only that chapter', () => expect(countInChapter([...all(1), refOf(2, 1)], 1)).toBe(4))
})
