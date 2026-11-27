import { create } from 'zustand'
import { persist } from 'zustand/middleware'

interface SettingsState {
  translationId: string | null
  setTranslationId: (id: string) => void
}
export const useSettings = create<SettingsState>()(
  persist((set) => ({ translationId: null, setTranslationId: (translationId) => set({ translationId }) }), {
    name: 'memorizer-settings',
  }),
)

/** Verses picked in the browser, as numbers within one chapter. */
interface SelectionState {
  key: string // "<translation>/<book>/<chapter>" — selection resets when it changes
  verses: number[]
  toggle: (key: string, n: number) => void
  setAll: (key: string, all: number[]) => void
  clear: () => void
}
export const useSelection = create<SelectionState>((set, get) => ({
  key: '',
  verses: [],
  toggle: (key, n) => {
    const base = get().key === key ? get().verses : []
    set({ key, verses: base.includes(n) ? base.filter((v) => v !== n) : [...base, n].sort((a, b) => a - b) })
  },
  setAll: (key, all) => set({ key, verses: all }),
  clear: () => set({ key: '', verses: [] }),
}))
