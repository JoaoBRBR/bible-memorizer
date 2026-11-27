import { describe, expect, it } from 'vitest'
import type { Chunk } from './db'
import { restrictChunk, retryUrl, weakIds } from './retry'

const seg = (id: string) => ({ id, kind: 'bible' as const, bookId: 'MAT', chapter: 5, verse: 1, text: id, original: id })
const chunk: Chunk = { id: 'c', title: 'C', segments: [seg('a'), seg('b'), seg('c')] }

describe('retry', () => {
  it('picks the weak verses', () => {
    expect(weakIds([{ segId: 'a', score: 1 }, { segId: 'b', score: 0.79 }, { segId: 'c', score: 0 }])).toEqual(['b', 'c'])
    expect(weakIds([{ segId: 'a', score: 0.8 }])).toEqual([])
  })
  it('builds the url', () => {
    expect(retryUrl('/memory/m/order/c', 2, ['b', 'c'])).toBe('/memory/m/order/c?retry=1&level=2&only=b,c')
  })
  it('limits a chunk to the verses asked for, keeping order', () => {
    expect(restrictChunk(chunk, ['c', 'a']).segments.map((s) => s.id)).toEqual(['a', 'c'])
    expect(restrictChunk(chunk, null)).toBe(chunk)
    expect(restrictChunk(chunk, ['zzz'])).toBe(chunk)
  })
})
