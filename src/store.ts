import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { DEFAULT_GOAL } from './lib/daily'
import type { EmojiMode } from './lib/emojiCue'
import type { Variant } from './lib/fade'
import type { VoiceSpeed } from './lib/speech'
import { detectLang, type Lang } from './lib/lang'
import type { Theme } from './lib/theme'
import { compareRefs, refOf, type VerseRef } from './lib/selection'

interface SettingsState {
  translationId: string | null
  setTranslationId: (id: string) => void
  /** Last variant used in Practice mode. */
  fadeVariant: Variant
  setFadeVariant: (v: Variant) => void
  /** Language of the interface (not of the Bible text). */
  lang: Lang
  setLang: (l: Lang) => void
  theme: Theme
  setTheme: (t: Theme) => void
  /** Games per day before the coach pauses to say "goal reached". */
  dailyGoal: number
  setDailyGoal: (n: number) => void
  /** How fast the phone's voice reads verses aloud. */
  voiceSpeed: VoiceSpeed
  setVoiceSpeed: (s: VoiceSpeed) => void
  /** Sound effects on or off. */
  soundOn: boolean
  setSoundOn: (on: boolean) => void
  /** How emojis on words show up in games. */
  emojiMode: EmojiMode
  setEmojiMode: (m: EmojiMode) => void
  /** How many times each game's instructions have been shown (they hide after a few views). */
  tipViews: Record<string, number>
  bumpTip: (id: string) => void
  resetTips: () => void
  /** Chunks whose verses are folded away in Details (remembered between visits). */
  hiddenVerses: Record<string, true>
  toggleVerses: (chunkId: string) => void
}
export const useSettings = create<SettingsState>()(
  persist((set) => ({
    translationId: null,
    setTranslationId: (translationId) => set({ translationId }),
    fadeVariant: 'type',
    setFadeVariant: (fadeVariant) => set({ fadeVariant }),
    lang: detectLang(),
    setLang: (lang) => set({ lang }),
    theme: 'system',
    setTheme: (theme) => set({ theme }),
    dailyGoal: DEFAULT_GOAL,
    setDailyGoal: (dailyGoal) => set({ dailyGoal }),
    voiceSpeed: 'normal',
    setVoiceSpeed: (voiceSpeed) => set({ voiceSpeed }),
    soundOn: true,
    setSoundOn: (soundOn) => set({ soundOn }),
    emojiMode: 'cue',
    setEmojiMode: (emojiMode) => set({ emojiMode }),
    tipViews: {},
    bumpTip: (id) => set((s) => ({ tipViews: { ...s.tipViews, [id]: (s.tipViews[id] ?? 0) + 1 } })),
    resetTips: () => set({ tipViews: {} }),
    hiddenVerses: {},
    toggleVerses: (chunkId) => set((s) => {
      const next = { ...s.hiddenVerses }
      if (next[chunkId]) delete next[chunkId]
      else next[chunkId] = true
      return { hiddenVerses: next }
    }),
  }), {
    name: 'memorizer-settings',
  }),
)

/**
 * Verses picked in the browser. A selection belongs to one translation + book and can span
 * several chapters ("c:v" refs); it resets when you start picking in another book.
 */
interface SelectionState {
  key: string // "<translation>/<book>"
  refs: VerseRef[]
  toggleVerse: (key: string, chapter: number, verse: number) => void
  /** Select (on) or deselect (off) every verse of the given chapters. */
  setChapters: (key: string, chapters: { chapter: number; count: number }[], on: boolean) => void
  clear: () => void
}

const edit = (state: SelectionState, key: string, fn: (set: Set<VerseRef>) => void) => {
  const set = new Set(state.key === key ? state.refs : [])
  fn(set)
  return { key, refs: [...set].sort(compareRefs) }
}

export const useSelection = create<SelectionState>((set) => ({
  key: '',
  refs: [],
  toggleVerse: (key, chapter, verse) =>
    set((s) => edit(s, key, (x) => { const r = refOf(chapter, verse); x.has(r) ? x.delete(r) : x.add(r) })),
  setChapters: (key, chapters, on) =>
    set((s) => edit(s, key, (x) => {
      for (const { chapter, count } of chapters)
        for (let v = 1; v <= count; v++) on ? x.add(refOf(chapter, v)) : x.delete(refOf(chapter, v))
    })),
  clear: () => set({ key: '', refs: [] }),
}))
