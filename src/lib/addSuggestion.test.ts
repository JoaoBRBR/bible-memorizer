import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { addSuggestion, suggestionRef } from './addSuggestion'
import type { Translation } from './bible'
import { db } from './db'
import { SUGGESTIONS, suggestionById } from './suggestions'

// A tiny translation with just Salmo 23 (1–6) and João 3:16.
const psalms = Array.from({ length: 22 }, () => ['x'])
psalms.push(['O Senhor é o meu pastor, nada me faltará.', 'Deitar-me faz em verdes pastos; guia-me mansamente a águas tranquilas.', 'Refrigera a minha alma.', 'Ainda que eu ande pelo vale da sombra da morte, não temerei mal algum.', 'Preparas uma mesa perante mim.', 'E habitarei na casa do Senhor para sempre.'])
const chapters = (n: number, last: string[][]) => [...Array.from({ length: n - 1 }, () => ['x']), ...last]
const t: Translation = {
  id: 'tiny', name: 'Tiny (test only)', lang: 'pt', license: 'x',
  books: [
    { id: 'PSA', name: 'Salmos', chapters: psalms },
    { id: 'JHN', name: 'João', chapters: chapters(3, [Array.from({ length: 15 }, () => 'x').concat(['Porque Deus amou o mundo de tal maneira que deu o seu Filho unigênito.'])]) },
  ],
}

beforeEach(() => db.memories.clear())

describe('addSuggestion', () => {
  it('creates a memory with the planned chunks, names, emojis and a link back to the suggestion', async () => {
    const s = suggestionById('sl-23')!
    const id = await addSuggestion(s, t)
    const m = (await db.memories.get(id))!
    expect(m.title).toBe('O Senhor é o meu pastor')
    expect(m.suggestionId).toBe('sl-23')
    expect(m.bookName).toBe('Salmos')
    expect(m.translationName).toBe('Tiny') // "(test only)" is cleaned
    expect(m.chunks.map((c) => [c.title, c.icon, c.segments.map((g) => g.verse)])).toEqual([
      ['Nada me faltará', '🐑', [1, 2, 3]], ['Contigo no vale escuro', '🌑', [4]], ['A mesa e a casa do Senhor', '🏠', [5, 6]],
    ])
    expect(m.chunks[0].segments[0].emojis).toEqual({ 5: '🐑' }) // "pastor"
    expect(m.chunks[0].segments[0].original).toBe(m.chunks[0].segments[0].text)
  })
  it('works for a single verse', async () => {
    const id = await addSuggestion(suggestionById('jo-3-16')!, t)
    const m = (await db.memories.get(id))!
    expect(m.chunks).toHaveLength(1)
    expect(m.chunks[0].segments.map((g) => g.verse)).toEqual([16])
  })
  it('refuses when the translation lacks the passage', async () => {
    await expect(addSuggestion(suggestionById('sl-91')!, t)).rejects.toThrow()
    expect(await db.memories.count()).toBe(0)
  })
  it('names the reference', () => {
    expect(suggestionRef(suggestionById('sl-91')!, 'Salmos')).toBe('Salmos 91:1–16')
    expect(suggestionRef(suggestionById('jo-3-16')!, 'João')).toBe('João 3:16')
    expect(SUGGESTIONS.length).toBeGreaterThan(15)
  })
})
