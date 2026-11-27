export interface ChunkVerse {
  chapter: number
  verse: number
  text: string
  /** True if this verse does not directly follow the previous selected verse. */
  startsRun: boolean
}

const SENTENCE_END = /[.!?…]["'”’)\]]*$/

/**
 * Suggest where chunks start (indices into `verses`, never 0).
 * Aims for ~`target` verses per chunk, preferring to end on a finished sentence,
 * always splitting at gaps in the selection, and preferring chapter boundaries.
 */
export function autoBreaks(verses: ChunkVerse[], target = 5): number[] {
  const breaks: number[] = []
  let size = 0
  for (let i = 0; i < verses.length; i++) {
    if (i > 0) {
      const prev = verses[i - 1]
      const cur = verses[i]
      const sentenceEnd = SENTENCE_END.test(prev.text.trim())
      const chapterChange = cur.chapter !== prev.chapter
      if (
        cur.startsRun ||
        (size >= target && sentenceEnd) ||
        size >= target * 2 ||
        (chapterChange && size >= 3)
      ) {
        breaks.push(i)
        size = 0
      }
    }
    size++
  }
  // Don't leave a lonely last verse unless the selection really has a gap there.
  const last = breaks[breaks.length - 1]
  if (last !== undefined && verses.length - last < 2 && !verses[last].startsRun) breaks.pop()
  return breaks
}

/** Split `items` into groups starting at each break index. */
export function splitAt<T>(items: T[], breaks: Iterable<number>): T[][] {
  const cuts = [...new Set(breaks)].filter((b) => b > 0 && b < items.length).sort((a, b) => a - b)
  const out: T[][] = []
  let from = 0
  for (const cut of [...cuts, items.length]) {
    out.push(items.slice(from, cut))
    from = cut
  }
  return out
}
