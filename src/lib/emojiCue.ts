import type { Segment } from './db'

/**
 * How word emojis show up in games:
 *  cue  - as a free cue while learning; the hardest levels hide them until you ask for help
 *  hint - only after you ask for help (Hint / Show)
 *  off  - never
 */
export type EmojiMode = 'cue' | 'hint' | 'off'
export const EMOJI_MODES: EmojiMode[] = ['cue', 'hint', 'off']

/** An emoji on a word you can't see (a gap, a blank block, a blurred word). */
export function emojiForHiddenWord(mode: EmojiMode, hardLevel: boolean, helped: boolean): boolean {
  if (mode === 'off') return false
  if (mode === 'hint') return helped
  return !hardLevel || helped
}

/** An emoji on a word whose text is on screen anyway (already placed, revealed, peeked). */
export const emojiForVisibleWord = (mode: EmojiMode): boolean => mode !== 'off'

/** The verse without its emojis, when they shouldn't show. */
export const withEmojis = <T extends Pick<Segment, 'emojis'>>(seg: T, show: boolean): T =>
  show || !seg.emojis ? seg : { ...seg, emojis: undefined }
