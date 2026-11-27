import { describe, expect, it } from 'vitest'
import type { Book } from './bible'
import { selectionToVerses } from './memory'

const book: Book = { id: 'X', name: 'Book', chapters: [['a', 'b', 'c'], ['d', 'e']] }

describe('selectionToVerses', () => {
  it('orders verses and keeps text', () => {
    const v = selectionToVerses(book, ['2:1', '1:3'])
    expect(v.map((x) => x.text)).toEqual(['c', 'd'])
  })
  it('treats the next chapter start as contiguous', () => {
    const v = selectionToVerses(book, ['1:3', '2:1'])
    expect(v.map((x) => x.startsRun)).toEqual([true, false])
  })
  it('flags gaps', () => {
    const v = selectionToVerses(book, ['1:1', '1:3'])
    expect(v.map((x) => x.startsRun)).toEqual([true, true])
  })
  it('skips refs that do not exist', () => {
    expect(selectionToVerses(book, ['9:9', '1:1'])).toHaveLength(1)
  })
})
