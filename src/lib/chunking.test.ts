import { describe, expect, it } from 'vitest'
import { autoBreaks, splitAt, type ChunkVerse } from './chunking'

const mk = (n: number, opts: { chapter?: (i: number) => number; text?: (i: number) => string; gap?: number } = {}): ChunkVerse[] =>
  Array.from({ length: n }, (_, i) => ({
    chapter: opts.chapter?.(i) ?? 1,
    verse: i + 1,
    text: opts.text?.(i) ?? `verse ${i}.`,
    startsRun: i === opts.gap,
  }))

describe('autoBreaks', () => {
  it('chunks by target size on sentence ends', () => {
    expect(autoBreaks(mk(12), 5)).toEqual([5, 10])
  })
  it('waits for a finished sentence', () => {
    // verses 0-5 end in commas; sentence ends at index 6
    const v = mk(12, { text: (i) => (i < 6 ? `part ${i},` : `end ${i}.`) })
    expect(autoBreaks(v, 5)[0]).toBe(7)
  })
  it('hard-caps a chunk at twice the target', () => {
    const v = mk(30, { text: (i) => `part ${i},` })
    expect(autoBreaks(v, 5)[0]).toBe(10)
  })
  it('splits at chapter boundaries once a chunk has 3+ verses', () => {
    const v = mk(10, { chapter: (i) => (i < 4 ? 1 : 2) })
    expect(autoBreaks(v, 8)).toContain(4)
  })
  it('always splits at selection gaps', () => {
    expect(autoBreaks(mk(6, { gap: 3 }), 10)).toEqual([3])
  })
  it('does not leave a lonely last verse', () => {
    expect(autoBreaks(mk(6), 5)).toEqual([])
  })
  it('returns no breaks for tiny selections', () => {
    expect(autoBreaks(mk(1), 5)).toEqual([])
    expect(autoBreaks([], 5)).toEqual([])
  })
})

describe('splitAt', () => {
  it('splits at indices', () => expect(splitAt([1, 2, 3, 4, 5], [2, 4])).toEqual([[1, 2], [3, 4], [5]]))
  it('ignores bad, duplicate and unsorted indices', () =>
    expect(splitAt([1, 2, 3], [0, 3, 2, 2, 99])).toEqual([[1, 2], [3]]))
  it('keeps everything in one group with no breaks', () => expect(splitAt([1, 2], [])).toEqual([[1, 2]]))
})
