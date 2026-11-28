import type { Lang } from './lang'

export interface EmojiItem { emoji: string; label: string; group: number; search: string }
export interface EmojiGroup { id: number; label: string }
export interface EmojiData { groups: EmojiGroup[]; items: EmojiItem[] }

/** Lowercase, no accents: "coração" matches "coracao". */
export const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim()

interface RawEmoji { unicode?: string; emoji?: string; label: string; group?: number; tags?: string[] }
interface RawMessages { groups: { order: number; message: string }[] }

/** Base emojis only (no skin-tone variants, no component glyphs), in the standard order. */
export function buildEmojiData(raw: RawEmoji[], messages: RawMessages): EmojiData {
  const hidden = new Set(messages.groups.filter((g) => g.order === 2).map((g) => g.order)) // "components"
  const items = raw
    .filter((e) => e.group !== undefined && !hidden.has(e.group))
    .map((e) => ({
      emoji: e.unicode ?? e.emoji ?? '',
      label: e.label,
      group: e.group as number,
      search: fold([e.label, ...(e.tags ?? [])].join(' ')),
    }))
    .filter((e) => e.emoji)
  const groups = messages.groups
    .filter((g) => g.order !== 2 && items.some((i) => i.group === g.order))
    .map((g) => ({ id: g.order, label: g.message }))
  return { groups, items }
}

export function searchEmojis(items: EmojiItem[], query: string, limit = 300): EmojiItem[] {
  const words = fold(query).split(/\s+/).filter(Boolean)
  if (!words.length) return []
  return items.filter((i) => words.every((w) => i.search.includes(w))).slice(0, limit)
}

const cache = new Map<Lang, Promise<EmojiData>>()

/** The full Unicode emoji list with names in the app's language. Loaded on demand (it is big). */
export function loadEmojis(lang: Lang): Promise<EmojiData> {
  let p = cache.get(lang)
  if (!p) {
    p = (lang === 'pt'
      ? Promise.all([import('emojibase-data/pt/compact.json'), import('emojibase-data/pt/messages.json')])
      : Promise.all([import('emojibase-data/en/compact.json'), import('emojibase-data/en/messages.json')])
    ).then(([c, m]) => buildEmojiData(c.default as RawEmoji[], m.default as RawMessages))
    p.catch(() => cache.delete(lang))
    cache.set(lang, p)
  }
  return p
}
