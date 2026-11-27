import { describe, expect, it } from 'vitest'
import type { Chunk } from './db'
import { CHUNK_ORDER_MIN, hasChunkOrder, markSlots, pickWindow } from './chunkOrder'

const chunks = (n: number): Chunk[] => Array.from({ length: n }, (_, i) => ({ id: `c${i}`, title: `T${i}`, segments: [] }))

describe('chunk order', () => {
  it('is offered only for memories with more than 5 chunks', () => {
    expect(hasChunkOrder(chunks(CHUNK_ORDER_MIN))).toBe(false)
    expect(hasChunkOrder(chunks(CHUNK_ORDER_MIN + 1))).toBe(true)
  })
  it('uses everything for a small memory and a consecutive window for a big one', () => {
    expect(pickWindow([1, 2, 3], 8)).toEqual([1, 2, 3])
    const items = Array.from({ length: 20 }, (_, i) => i)
    expect(pickWindow(items, 8, () => 0)).toEqual([0, 1, 2, 3, 4, 5, 6, 7])
    expect(pickWindow(items, 8, () => 0.9999)).toEqual([12, 13, 14, 15, 16, 17, 18, 19])
    const w = pickWindow(items, 8, () => 0.5)
    expect(w).toHaveLength(8)
    expect(w[7] - w[0]).toBe(7)
  })
  it('marks each slot right, wrong, or empty', () => {
    expect(markSlots(['a', 'b', 'c'], ['a', 'c', undefined])).toEqual([true, false, null])
  })
})
