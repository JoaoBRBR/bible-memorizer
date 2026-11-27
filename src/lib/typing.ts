/** Word-level scoring for "type it from memory". Case, punctuation and accents are ignored. */

export type OpKind = 'correct' | 'close' | 'wrong' | 'missing' | 'extra'
export interface Op { kind: OpKind; expected?: string; typed?: string }
export interface TypingResult { ops: Op[]; accuracy: number; correct: number; close: number; wrong: number; missing: number; extra: number; expectedCount: number }

/** Words as the user sees them (hyphens and dashes separate words). Pure punctuation is dropped. */
export function tokenize(text: string): string[] {
  return text.split(/[\s\-–—]+/).filter((w) => normalize(w) !== '')
}

export function normalize(word: string): string {
  return word.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/[^\p{L}\p{N}]/gu, '')
}

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    }
    prev = cur
  }
  return prev[b.length]
}

/** A near miss: tolerate 1 typo in words of 4+ letters, 2 typos in words of 8+. */
export function isClose(a: string, b: string): boolean {
  const len = Math.max(a.length, b.length)
  if (len < 4) return false
  return levenshtein(a, b) <= (len >= 8 ? 2 : 1)
}

const CLOSE_COST = 0.4

export function scoreTyping(expectedText: string, typedText: string): TypingResult {
  const exp = tokenize(expectedText)
  const typ = tokenize(typedText)
  const en = exp.map(normalize)
  const tn = typ.map(normalize)
  const n = exp.length
  const m = typ.length

  // Align the two word lists with the cheapest sequence of match/substitute/skip steps.
  const cost: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0))
  for (let i = 1; i <= n; i++) cost[i][0] = i
  for (let j = 1; j <= m; j++) cost[0][j] = j
  const pair = (i: number, j: number) => (en[i] === tn[j] ? 0 : isClose(en[i], tn[j]) ? CLOSE_COST : 1)
  for (let i = 1; i <= n; i++)
    for (let j = 1; j <= m; j++)
      cost[i][j] = Math.min(cost[i - 1][j - 1] + pair(i - 1, j - 1), cost[i - 1][j] + 1, cost[i][j - 1] + 1)

  const ops: Op[] = []
  let i = n
  let j = m
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && Math.abs(cost[i][j] - (cost[i - 1][j - 1] + pair(i - 1, j - 1))) < 1e-9) {
      const p = pair(i - 1, j - 1)
      ops.push({ kind: p === 0 ? 'correct' : p === CLOSE_COST ? 'close' : 'wrong', expected: exp[i - 1], typed: typ[j - 1] })
      i--; j--
    } else if (i > 0 && Math.abs(cost[i][j] - (cost[i - 1][j] + 1)) < 1e-9) {
      ops.push({ kind: 'missing', expected: exp[i - 1] })
      i--
    } else {
      ops.push({ kind: 'extra', typed: typ[j - 1] })
      j--
    }
  }
  ops.reverse()

  const count = (k: OpKind) => ops.filter((o) => o.kind === k).length
  const correct = count('correct'), close = count('close'), wrong = count('wrong'), missing = count('missing'), extra = count('extra')
  const accuracy = n === 0 ? 0 : Math.max(0, (correct + close * 0.5 - extra * 0.5) / n)
  return { ops, accuracy, correct, close, wrong, missing, extra, expectedCount: n }
}

const INITIAL = /^([^\p{L}\p{N}]*)([\p{L}\p{N}])[\p{L}\p{N}'’]*(.*)$/u

/**
 * "Blessed," -> "B,"  (first letter of one word, keeping surrounding punctuation).
 * Hyphenated words keep a letter per part: "Bem-aventurados," -> "B-a,".
 */
export function initialOf(word: string): string {
  return word
    .split(/([-–—])/)
    .map((part) => {
      const m = part.match(INITIAL)
      return m ? `${m[1]}${m[2]}${m[3]}` : part
    })
    .join('')
}

/** "Blessed are the poor." -> "B a t p." */
export function initials(text: string): string {
  return text.split(/\s+/).filter(Boolean).map(initialOf).join(' ')
}

/** Typing speed: standard "word" = 5 characters. */
export function wordsPerMinute(chars: number, ms: number): number {
  return ms > 0 ? Math.round((chars / 5) / (ms / 60000)) : 0
}
