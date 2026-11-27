/** Score for the first-letters game: every word you had to peek at costs you. */
export function lettersScore(totalWords: number, revealedWords: number): number {
  if (totalWords <= 0) return 0
  return Math.max(0, 1 - revealedWords / totalWords)
}
