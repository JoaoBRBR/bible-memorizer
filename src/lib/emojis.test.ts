import { describe, expect, it } from 'vitest'
import { ICONS } from '../components/IconPicker'
import { buildEmojiData, fold, searchEmojis } from './emojis'

const messages = { groups: [{ order: 0, message: 'Faces' }, { order: 1, message: 'People' }, { order: 2, message: 'Components' }, { order: 3, message: 'Animals' }] }
const raw = [
  { unicode: '🇦', label: 'regional indicator A' }, // no group: dropped
  { unicode: '😀', label: 'grinning face', group: 0, tags: ['smile'] },
  { unicode: '🏻', label: 'light skin tone', group: 2 }, // component: dropped
  { unicode: '❤️', label: 'coração vermelho', group: 0, tags: ['amor'] },
  { unicode: '🐑', label: 'ovelha', group: 3, tags: ['animal'] },
]

describe('emoji data', () => {
  it('keeps real emojis, drops components and unnamed glyphs, and lists only groups that have emojis', () => {
    const d = buildEmojiData(raw, messages)
    expect(d.items.map((i) => i.emoji)).toEqual(['😀', '❤️', '🐑'])
    expect(d.groups.map((g) => g.label)).toEqual(['Faces', 'Animals'])
  })
  it('searches names and tags, ignoring case and accents, all words must match', () => {
    const { items } = buildEmojiData(raw, messages)
    expect(searchEmojis(items, 'CORACAO').map((i) => i.emoji)).toEqual(['❤️'])
    expect(searchEmojis(items, 'smile')).toHaveLength(1)
    expect(searchEmojis(items, 'face smile')).toHaveLength(1)
    expect(searchEmojis(items, 'face ovelha')).toHaveLength(0)
    expect(searchEmojis(items, '   ')).toEqual([])
  })
  it('folds accents', () => expect(fold('Ação')).toBe('acao'))
})

describe('quick picks', () => {
  it('has no duplicates', () => {
    const plain = ICONS.map((e) => e.replace(/️/g, ''))
    expect(new Set(plain).size).toBe(plain.length)
  })
})
