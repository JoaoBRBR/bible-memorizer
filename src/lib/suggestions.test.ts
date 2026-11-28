import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { Translation } from './bible'
import type { Chunk } from './db'
import { SUGGESTIONS, applyAnchors, levelOf, suggestionChunks, suggestionsOf, verseCount } from './suggestions'

const seg = (verse: number, text: string) => ({ id: `s${verse}`, kind: 'bible' as const, bookId: 'PSA', chapter: 23, verse, text, original: text })
let counter = 0
const nextId = () => `id${counter++}`

describe('the list itself', () => {
  it('has unique ids and sensible, gap-free chunks inside each passage', () => {
    expect(new Set(SUGGESTIONS.map((s) => s.id)).size).toBe(SUGGESTIONS.length)
    for (const s of SUGGESTIONS) {
      expect(s.from).toBeLessThanOrEqual(s.to)
      expect(s.chunks[0].from, s.id).toBe(s.from)
      expect(s.chunks[s.chunks.length - 1].to, s.id).toBe(s.to)
      s.chunks.slice(1).forEach((c, i) => expect(c.from, `${s.id} chunk ${i + 2}`).toBe(s.chunks[i].to + 1))
      for (const c of s.chunks) { expect(c.title.length).toBeGreaterThan(2); expect(c.icon.length).toBeGreaterThan(0) }
      for (const a of s.anchors) { expect(a.verse, s.id).toBeGreaterThanOrEqual(s.from); expect(a.verse, s.id).toBeLessThanOrEqual(s.to) }
    }
  })
  it('offers easy ones first and warns about size by level', () => {
    expect(suggestionsOf('easy').length).toBeGreaterThanOrEqual(5)
    expect(suggestionsOf('medium').length).toBeGreaterThanOrEqual(5)
    expect(suggestionsOf('hard').length).toBeGreaterThanOrEqual(4)
    expect(levelOf({ from: 16, to: 16 })).toBe('easy')
    expect(levelOf({ from: 1, to: 3 })).toBe('easy')
    expect(levelOf({ from: 1, to: 4 })).toBe('medium')
    expect(levelOf({ from: 1, to: 8 })).toBe('medium')
    expect(levelOf({ from: 1, to: 9 })).toBe('hard')
    expect(suggestionsOf('hard').every((s) => verseCount(s) > 8)).toBe(true)
  })
  it('includes the ones asked for', () => {
    for (const id of ['sl-91', 'sl-1', 'jo-1-1', '1co-13']) expect(SUGGESTIONS.some((s) => s.id === id), id).toBe(true)
  })
})

describe('applyAnchors', () => {
  const chunks: Chunk[] = [{ id: 'c', title: 'C', segments: [
    seg(1, 'O Senhor é o meu pastor; nada me faltará.'),
    seg(2, 'Ele me faz repousar em pastos verdejantes, guia-me mansamente a águas tranquilas.'),
  ] }]
  it('puts the emoji on the first word that matches, by keyword, in the right verse', () => {
    const out = applyAnchors(chunks, [{ verse: 1, words: ['pastor'], emoji: '🐑' }, { verse: 2, words: ['pasto*'], emoji: '🌿' }, { verse: 2, words: ['aguas'], emoji: '💧' }])
    expect(out[0].segments[0].emojis).toEqual({ 5: '🐑' })
    expect(out[0].segments[1].emojis).toEqual({ 5: '🌿', 10: '💧' })
  })
  it('ignores accents and case, skips anchors that find nothing, and never puts two on one word', () => {
    const out = applyAnchors(chunks, [{ verse: 1, words: ['PASTOR'], emoji: '🐑' }, { verse: 1, words: ['pastor'], emoji: '🔥' }, { verse: 1, words: ['leao'], emoji: '🦁' }, { verse: 2, words: ['pastor'], emoji: '❌' }])
    expect(out[0].segments[0].emojis).toEqual({ 5: '🐑' })
    expect(out[0].segments[1].emojis).toBeUndefined()
  })
  it('does not change the words', () => {
    expect(applyAnchors(chunks, [{ verse: 1, words: ['pastor'], emoji: '🐑' }])[0].segments[0].text).toBe(chunks[0].segments[0].text)
  })
})

describe('against the Bible texts on this machine', () => {
  const ids = existsSync('public/bibles/index.json') ? (JSON.parse(readFileSync('public/bibles/index.json', 'utf8')) as { id: string }[]).map((t) => t.id) : []
  for (const id of ids) {
    it(`${id}: every suggestion exists, with all its verses, and most emojis find a word`, () => {
      const t = JSON.parse(readFileSync(`public/bibles/${id}.json`, 'utf8')) as Translation
      const report: string[] = []
      for (const s of SUGGESTIONS) {
        const out = suggestionChunks(s, t, nextId)
        expect(out, s.id).not.toBeNull()
        const verses = out!.chunks.flatMap((c) => c.segments)
        expect(verses.length, `${id} ${s.id}`).toBe(verseCount(s))
        const placed = verses.reduce((n, v) => n + Object.keys(v.emojis ?? {}).length, 0)
        if (placed < s.anchors.length) report.push(`${s.id} ${placed}/${s.anchors.length}`)
        expect(placed, `${id} ${s.id} should have at least one emoji`).toBeGreaterThan(0)
      }
      if (report.length) console.log(`[${id}] emojis that found no word: ${report.join(', ')}`)
    })
  }
})
