import { describe, expect, it } from 'vitest'
import { emojiForHiddenWord, emojiForVisibleWord, withEmojis } from './emojiCue'

describe('emojis on hidden words', () => {
  it('cue: shown while learning, hidden at the hard levels unless you asked for help', () => {
    expect(emojiForHiddenWord('cue', false, false)).toBe(true)
    expect(emojiForHiddenWord('cue', true, false)).toBe(false)
    expect(emojiForHiddenWord('cue', true, true)).toBe(true)
  })
  it('hint: only after help', () => {
    expect(emojiForHiddenWord('hint', false, false)).toBe(false)
    expect(emojiForHiddenWord('hint', false, true)).toBe(true)
  })
  it('off: never', () => expect([false, true].map((h) => emojiForHiddenWord('off', false, h))).toEqual([false, false]))
})

describe('emojis on visible words', () => {
  it('shown unless off', () => expect((['cue', 'hint', 'off'] as const).map(emojiForVisibleWord)).toEqual([true, true, false]))
  it('withEmojis strips them when asked, keeping the rest', () => {
    const seg = { text: 'a', emojis: { 0: '🐑' } }
    expect(withEmojis(seg, true)).toBe(seg)
    expect(withEmojis(seg, false)).toEqual({ text: 'a', emojis: undefined })
  })
})
