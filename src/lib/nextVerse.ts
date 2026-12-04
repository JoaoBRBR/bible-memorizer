import type { Segment } from './db'
import { lettersAccuracy } from './exam'
import type { TFn } from './lang'
import { shuffle } from './order'
import { scoreTyping, tokenize } from './typing'

/**
 * "What comes next?": you see the end of a verse and have to produce the start of the one after it.
 * That is where long passages usually come apart, and it crosses chunk boundaries too.
 * Levels: 0 pick the next verse out of a few, 1 first letters, 2 type the opening words, 3 say it yourself.
 */
export const NEXT_MAX = 3
export const TAIL_WORDS = 8
export const OPENING_WORDS = 4
export const PICK_WORDS = 7

export interface Transition { prev: Segment; target: Segment }

/** For each verse of the chunk: the verse before it in the whole memory (none for the very first verse). */
export function transitionsFor(segments: Segment[], allSegments: Segment[]): Transition[] {
  const index = new Map(allSegments.map((s, i) => [s.id, i]))
  return segments.flatMap((target) => {
    const i = index.get(target.id)
    const prev = i === undefined || i === 0 ? undefined : allSegments[i - 1]
    return prev ? [{ prev, target }] : []
  })
}

const words = (text: string) => text.split(/\s+/).filter(Boolean)

/** The last few words of a verse, with dots in front when it is cut: "… nada me faltará." */
export function tail(text: string, n = TAIL_WORDS): string {
  const w = words(text)
  return w.length <= n ? text : `… ${w.slice(-n).join(' ')}`
}

/** The first few words of a verse, with dots after when it is cut. */
export function opening(text: string, n = PICK_WORDS): string {
  const w = words(text)
  return w.length <= n ? text : `${w.slice(0, n).join(' ')} …`
}

/** The verses offered at level 0: the right one and wrong ones from the same memory, shuffled. */
export function nextOptions(tr: Transition, allSegments: Segment[], total = 4, rng: () => number = Math.random): Segment[] {
  const others = allSegments.filter((s) => s.id !== tr.target.id && s.id !== tr.prev.id)
  return shuffle([tr.target, ...shuffle(others, rng).slice(0, Math.max(1, total - 1))], rng)
}

/** The words you have to give at levels 1 and 2. */
export const expectedOpening = (text: string, n = OPENING_WORDS): string[] => tokenize(text).slice(0, n)

/** Is the answer right? Level 1: the first letters. Level 2: the words, small typos allowed. */
export function gradeNext(level: number, expected: string[], typed: string): boolean {
  if (!expected.length) return false
  if (level === 1) return lettersAccuracy(expected.join(' '), typed) === 1
  return scoreTyping(expected.join(' '), typed).accuracy >= 0.85
}

/** 1 for the first try, half after mistakes, nothing when shown. At level 3 you grade yourself. */
export const nextScore = (outcome: 'first' | 'late' | 'shown') => (outcome === 'first' ? 1 : outcome === 'late' ? 0.5 : 0)

export const nextTier = (level: number): 1 | 2 | 3 => (level <= 0 ? 1 : level === 1 ? 2 : 3)

export const nextLevelLabel = (level: number, t: TFn) =>
  level <= 0 ? t('pick the next verse') : level === 1 ? t('first letters of the next verse') : level === 2 ? t('type how it begins') : t('say the next verse')
