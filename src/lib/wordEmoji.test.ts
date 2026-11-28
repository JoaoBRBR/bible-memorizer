import { describe, expect, it } from 'vitest'
import type { Chunk } from './db'
import { editSegmentIn } from './edit'
import { emojiAt, hasEmojis, setWordEmoji, wordTokens } from './wordEmoji'
import { scorableWords } from './marks'

const seg = (id: string, text: string) => ({ id, kind: 'bible' as const, bookId: 'MAT', chapter: 5, verse: 1, text, original: text })
const chunks = (): Chunk[] => [{ id: 'c', title: 'C', segments: [seg('a', 'Blessed are the meek'), seg('b', 'second verse')] }]

describe('wordTokens', () => {
  it('numbers the words games use and skips punctuation-only tokens', () => {
    expect(wordTokens('Blessed — are the meek')).toEqual([
      { text: 'Blessed', index: 0 }, { text: '—', index: null }, { text: 'are', index: 1 }, { text: 'the', index: 2 }, { text: 'meek', index: 3 },
    ])
  })
  it('uses the same numbering as the other games (marks)', () => {
    const text = 'Bem-aventurados — os humildes, porque'
    expect(wordTokens(text).filter((t) => t.index !== null)).toHaveLength(scorableWords(text).length)
  })
})

describe('setWordEmoji', () => {
  it('puts an emoji on one word of one verse', () => {
    const out = setWordEmoji(chunks(), 'a', 3, '🐑')
    expect(emojiAt(out[0].segments[0], 3)).toBe('🐑')
    expect(emojiAt(out[0].segments[0], 2)).toBeUndefined()
    expect(out[0].segments[1]).toBe(chunks()[0].segments[1] && out[0].segments[1])
    expect(hasEmojis(out[0].segments[1])).toBe(false)
  })
  it('replaces, then removes (and drops the empty map)', () => {
    let out = setWordEmoji(chunks(), 'a', 1, '🐑')
    out = setWordEmoji(out, 'a', 1, '🔥')
    expect(emojiAt(out[0].segments[0], 1)).toBe('🔥')
    out = setWordEmoji(out, 'a', 1, undefined)
    expect('emojis' in out[0].segments[0]).toBe(false)
  })
  it('does not change the words, so progress is not touched', () => {
    expect(setWordEmoji(chunks(), 'a', 0, '🙏')[0].segments[0].text).toBe('Blessed are the meek')
  })
  it('index null has no emoji', () => expect(emojiAt({ emojis: { 0: 'x' } }, null)).toBeUndefined())
})

describe('editing the words', () => {
  it('keeps the emojis when the text is unchanged, drops them when the words change', () => {
    const withEmoji = setWordEmoji(chunks(), 'a', 3, '🐑')
    const same = editSegmentIn(withEmoji, 'a', { text: 'Blessed are the meek', source: 'ARA' })
    expect(emojiAt(same[0].segments[0], 3)).toBe('🐑')
    const changed = editSegmentIn(withEmoji, 'a', { text: 'Blessed are the poor in spirit' })
    expect(hasEmojis(changed[0].segments[0])).toBe(false)
  })
})
