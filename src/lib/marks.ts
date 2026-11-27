import { useLiveQuery } from 'dexie-react-hooks'
import { db, type MarkRecord } from './db'
import { isScorable } from './fade'

/** The words of a verse that games work with (punctuation-only tokens are skipped). */
export const scorableWords = (text: string) => text.split(/\s+/).filter(isScorable)

/** A marked word is dropped after being got right in this many perfect verses in a row. */
export const CLEAR_AFTER = 2

export type MarkedWord = MarkRecord['words'][number]

/** Add the word if it isn't marked, remove it if it is. `i` indexes `scorableWords(text)`. */
export function toggleMark(words: MarkedWord[], i: number): MarkedWord[] {
  return words.some((w) => w.i === i) ? words.filter((w) => w.i !== i) : [...words, { i, ok: 0 }].sort((a, b) => a.i - b.i)
}

/**
 * After a verse was played with gaps at `gapIdx`: marked words that were gaps move closer to being
 * forgiven when the verse was perfect, and start over when it was not. Other marks are untouched.
 */
export function afterOrderVerse(words: MarkedWord[], gapIdx: number[], perfect: boolean): MarkedWord[] {
  const gaps = new Set(gapIdx)
  return words.flatMap((w) => {
    if (!gaps.has(w.i)) return [w]
    if (!perfect) return [{ ...w, ok: 0 }]
    return w.ok + 1 >= CLEAR_AFTER ? [] : [{ ...w, ok: w.ok + 1 }]
  })
}

export const markedIndices = (rec: Pick<MarkRecord, 'words'> | undefined): number[] => (rec?.words ?? []).map((w) => w.i)

export async function saveMarks(memoryId: string, segId: string, words: MarkedWord[]): Promise<void> {
  if (!words.length) { await db.marks.delete(segId); return }
  await db.marks.put({ id: segId, memoryId, words, updatedAt: Date.now() })
}

/** Live map: verse id -> its marked words, for one memory. */
export const useMarks = (memoryId: string) =>
  useLiveQuery(async () => new Map((await db.marks.where('memoryId').equals(memoryId).toArray()).map((m) => [m.id, m])), [memoryId])
