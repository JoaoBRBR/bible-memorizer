import { describe, expect, it } from 'vitest'
import type { Memory } from './db'
import { ALL_CHUNK, chunkOf } from './scope'

const seg = (id: string) => ({ id, kind: 'bible' as const, bookId: 'MAT', chapter: 5, verse: 1, text: id, original: id })
const memory: Memory = {
  id: 'm', title: 'Sermon', translationId: 'x', translationName: 'X', bookId: 'MAT', bookName: 'Mat', createdAt: 0, updatedAt: 0,
  chunks: [{ id: 'a', title: 'A', segments: [seg('1'), seg('2')] }, { id: 'b', title: 'B', segments: [seg('3')] }],
}

describe('chunkOf', () => {
  it('finds a real chunk', () => expect(chunkOf(memory, 'b')?.title).toBe('B'))
  it('builds the whole memory for "all", in order, named after the memory', () => {
    const c = chunkOf(memory, ALL_CHUNK)!
    expect(c.title).toBe('Sermon')
    expect(c.segments.map((s) => s.id)).toEqual(['1', '2', '3'])
  })
  it('is undefined for unknown chunks or no memory', () => {
    expect(chunkOf(memory, 'zzz')).toBeUndefined()
    expect(chunkOf(null, 'a')).toBeUndefined()
  })
})
