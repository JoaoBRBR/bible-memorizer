import type { Book } from './bible'

/** A selected verse is stored as "chapter:verse" (both 1-based). */
export type VerseRef = string
export const refOf = (chapter: number, verse: number): VerseRef => `${chapter}:${verse}`
export const parseRef = (r: VerseRef): [number, number] => {
  const [c, v] = r.split(':').map(Number)
  return [c, v]
}
export const compareRefs = (a: VerseRef, b: VerseRef) => {
  const [ac, av] = parseRef(a)
  const [bc, bv] = parseRef(b)
  return ac - bc || av - bv
}

/** How many verses of `chapter` are selected. */
export function countInChapter(refs: VerseRef[], chapter: number): number {
  return refs.reduce((n, r) => n + (parseRef(r)[0] === chapter ? 1 : 0), 0)
}

/**
 * Human label for a selection, merging contiguous verses across chapter boundaries:
 * "Matthew 5–7", "Matthew 5:3–12", "Matthew 5:3–6:4", "John 3:16, 14:6".
 */
export function formatSelection(book: Book, refs: VerseRef[]): string {
  if (!refs.length) return ''
  const offsets: number[] = []
  let total = 0
  for (const ch of book.chapters) { offsets.push(total); total += ch.length }
  const indexOf = (c: number, v: number) => offsets[c - 1] + v - 1

  const sorted = [...new Set(refs)].sort(compareRefs).map(parseRef)
  const runs: Array<{ from: [number, number]; to: [number, number] }> = []
  let prev = -2
  for (const [c, v] of sorted) {
    const idx = indexOf(c, v)
    if (idx === prev + 1) runs[runs.length - 1].to = [c, v]
    else runs.push({ from: [c, v], to: [c, v] })
    prev = idx
  }

  const parts = runs.map(({ from: [c1, v1], to: [c2, v2] }) => {
    const fullStart = v1 === 1
    const fullEnd = v2 === book.chapters[c2 - 1].length
    if (fullStart && fullEnd) return c1 === c2 ? `${c1}` : `${c1}–${c2}`
    if (c1 === c2) return v1 === v2 ? `${c1}:${v1}` : `${c1}:${v1}–${v2}`
    return `${c1}:${v1}–${c2}:${v2}`
  })
  return `${book.name} ${parts.join(', ')}`
}
