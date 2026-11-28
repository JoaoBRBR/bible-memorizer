/** How many words of a verse of `n` words are blurred at each step: a few at first, all of them at the end. */
export function blurPlan(n: number): number[] {
  if (n <= 0) return []
  const first = n < 4 ? 1 : Math.min(3, Math.max(2, Math.round(n * 0.15)))
  const counts = [first]
  for (const f of [0.3, 0.45, 0.6, 0.75, 0.9]) {
    const c = Math.min(n, Math.max(counts[counts.length - 1] + 1, Math.round(n * f)))
    if (c < n) counts.push(c)
  }
  if (counts[counts.length - 1] !== n) counts.push(n)
  return counts
}

/** Blur: 1 for a clean run, minus a share for every "missed" along the way. */
export const blurScore = (misses: number, steps: number, skipped = false) =>
  skipped || steps <= 0 ? 0 : Math.max(0, 1 - misses / steps)

/** Card by card: right first time = 1, right after trying again = 0.7, given up = 0.2. */
export const cardScore = (misses: number, gaveUp: boolean) => (gaveUp ? 0.2 : misses === 0 ? 1 : 0.7)
