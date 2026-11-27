import { describe, expect, it } from 'vitest'
import { verseLabel } from './MemoryRead'

describe('verseLabel', () => {
  it('shows chapter and verse at the start of a section', () => expect(verseLabel({ chapter: 5, verse: 3 }, undefined)).toBe('5:3'))
  it('shows just the verse number within the same chapter', () => expect(verseLabel({ chapter: 5, verse: 4 }, { chapter: 5 })).toBe('4'))
  it('shows chapter and verse again when the chapter changes', () => expect(verseLabel({ chapter: 6, verse: 1 }, { chapter: 5 })).toBe('6:1'))
})
