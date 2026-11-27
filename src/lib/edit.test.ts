import { describe, expect, it } from 'vitest'
import type { Chunk } from './db'
import { editSegmentIn, isEdited, revertSegmentIn } from './edit'

const seg = (id: string, verse: number) => ({ id, kind: 'bible' as const, bookId: 'MAT', chapter: 5, verse, text: `verse ${verse}`, original: `verse ${verse}` })
const chunks: Chunk[] = [{ id: 'c1', title: 'One', segments: [seg('s1', 1), seg('s2', 2)] }]

describe('editSegmentIn', () => {
  it('changes only the chosen verse and keeps the original', () => {
    const next = editSegmentIn(chunks, 's1', { text: 'other words', source: 'ARA' })
    const [a, b] = next[0].segments
    expect(a).toMatchObject({ text: 'other words', original: 'verse 1', source: 'ARA' })
    expect(isEdited(a)).toBe(true)
    expect(b).toBe(chunks[0].segments[1])
  })
  it('returns the same array when nothing changes, and ignores blank text', () => {
    expect(editSegmentIn(chunks, 's1', { text: 'verse 1' })).toBe(chunks)
    expect(editSegmentIn(chunks, 's1', { text: '   ' })).toBe(chunks)
  })
  it('going back to the original text clears the edited state', () => {
    const edited = editSegmentIn(chunks, 's1', { text: 'x', source: 'ARA' })
    const back = editSegmentIn(edited, 's1', { text: 'verse 1', source: 'ARA' })
    expect(isEdited(back[0].segments[0])).toBe(false)
    expect(back[0].segments[0].source).toBeUndefined()
  })
  it('revertSegmentIn restores the original', () => {
    const edited = editSegmentIn(chunks, 's1', { text: 'x', source: 'ARA' })
    expect(revertSegmentIn(edited, 's1')[0].segments[0]).toMatchObject({ text: 'verse 1', source: undefined })
  })
})
