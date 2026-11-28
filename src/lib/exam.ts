import type { Chunk, ExamResult, Segment } from './db'
import { dayKey } from './streak'
import { levenshtein, normalize, scoreTyping, tokenize } from './typing'

export const EXAM_PASS = 0.9
export const SPOT_COUNT = 5
/** A pass proves it for this many days; the next pass proves it for longer. */
export const REEXAM_DAYS = [30, 90, 180] as const
const DAY = 86_400_000

export type ExamMode = 'full' | 'letters'

export interface Spot { seg: Segment; chunkId: string }

const shuffled = <T,>(items: T[], rng: () => number) => {
  const a = [...items]
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] }
  return a
}

/**
 * Verses to be asked, spread over the memory: take chunks in a shuffled order (round after round)
 * and a random verse from each, until `count` verses are picked. Returned in reading order.
 */
export function pickSpots(chunks: Chunk[], count = SPOT_COUNT, rng: () => number = Math.random): Spot[] {
  const pool = chunks.map((c) => ({ chunkId: c.id, left: shuffled(c.segments, rng) })).filter((c) => c.left.length)
  const total = pool.reduce((n, c) => n + c.left.length, 0)
  const want = Math.min(count, total)
  const picked: Spot[] = []
  while (picked.length < want) {
    for (const c of shuffled(pool, rng)) {
      const seg = c.left.pop()
      if (seg && picked.length < want) picked.push({ seg, chunkId: c.chunkId })
    }
  }
  const order = new Map(chunks.flatMap((c) => c.segments).map((s, i) => [s.id, i]))
  return picked.sort((a, b) => order.get(a.seg.id)! - order.get(b.seg.id)!)
}

/** Letters mode: how close the typed initials are to the real ones (spaces and punctuation ignored). */
export function lettersAccuracy(expectedText: string, typed: string): number {
  const expected = tokenize(expectedText).map((w) => normalize(w)[0] ?? '').join('')
  const got = normalize(typed)
  if (!expected) return 0
  return Math.max(0, 1 - levenshtein(expected, got) / Math.max(expected.length, got.length))
}

/** 0..1 for one answer. */
export function gradeAnswer(mode: ExamMode, expectedText: string, typed: string): number {
  return mode === 'letters' ? lettersAccuracy(expectedText, typed) : scoreTyping(expectedText, typed).accuracy
}

export interface Graded { score: number; words: number }
const weighted = (items: Graded[]) => {
  const w = items.reduce((n, i) => n + i.words, 0)
  return w ? items.reduce((n, i) => n + i.score * i.words, 0) / w : 0
}

/** Both parts must reach the bar: knowing the verses on their own is not enough, nor is only the flow. */
export function examOutcome(spots: Graded[], run: Graded[]) {
  const spotScore = weighted(spots)
  const runScore = weighted(run)
  return { spotScore, runScore, score: weighted([...spots, ...run]), passed: spotScore >= EXAM_PASS && runScore >= EXAM_PASS }
}

export type ExamStatus =
  | { state: 'none'; triedToday: boolean }
  | { state: 'passed'; lastPassAt: number; dueAt: number; passes: number; mode: ExamMode; score: number; triedToday: boolean }
  | { state: 'due'; lastPassAt: number; dueAt: number; passes: number; mode: ExamMode; score: number; triedToday: boolean }

/** Where the memory stands: never passed, passed (and until when), or due for a re-test. */
export function examStatus(exams: Pick<ExamResult, 'at' | 'passed' | 'mode' | 'score'>[], now = Date.now()): ExamStatus {
  const triedToday = exams.some((e) => dayKey(e.at) === dayKey(now))
  const passes = exams.filter((e) => e.passed).sort((a, b) => a.at - b.at)
  if (!passes.length) return { state: 'none', triedToday }
  const last = passes[passes.length - 1]
  const dueAt = last.at + REEXAM_DAYS[Math.min(passes.length, REEXAM_DAYS.length) - 1] * DAY
  const base = { lastPassAt: last.at, dueAt, passes: passes.length, mode: last.mode, score: last.score, triedToday }
  return now >= dueAt ? { state: 'due', ...base } : { state: 'passed', ...base }
}

/** The test opens when every chunk has been cleared on the Path. */
export const examUnlocked = (chunkCleared: boolean[]) => chunkCleared.length > 0 && chunkCleared.every(Boolean)

/** Can the exam be taken now? Once a day, never-passed or due. */
export const canTakeExam = (unlocked: boolean, status: ExamStatus) =>
  unlocked && !status.triedToday && status.state !== 'passed'
