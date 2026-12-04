import { create } from 'zustand'
import { useSettings } from '../store'

export type SpeechLang = 'pt' | 'en'
export type VoiceSpeed = 'normal' | 'slow'

export const speechSupported = () => typeof window !== 'undefined' && 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window

export const speechRate = (speed: VoiceSpeed) => (speed === 'slow' ? 0.8 : 1)

const PT_WORDS = new Set(['de', 'que', 'e', 'o', 'a', 'os', 'as', 'não', 'nao', 'um', 'uma', 'para', 'com', 'do', 'da', 'em', 'se', 'por', 'meu', 'seu', 'nos', 'te', 'me', 'mas', 'é'])
const EN_WORDS = new Set(['the', 'and', 'of', 'to', 'in', 'that', 'is', 'for', 'with', 'you', 'he', 'his', 'not', 'be', 'but', 'my', 'thy', 'thee', 'shall', 'unto', 'lord'])

/** Portuguese or English? Counts common words of each. Falls back to `fallback` when it can't tell. */
export function guessLang(text: string, fallback: SpeechLang): SpeechLang {
  let pt = 0
  let en = 0
  for (const w of text.toLowerCase().split(/[^\p{L}]+/u)) {
    if (PT_WORDS.has(w)) pt++
    if (EN_WORDS.has(w)) en++
  }
  return pt === en ? fallback : pt > en ? 'pt' : 'en'
}

interface VoiceLike { lang: string; name: string }

/** The best voice for a language: an exact regional match first (pt-BR), then any pt; nicer-sounding names first. */
export function pickVoice<T extends VoiceLike>(voices: T[], lang: SpeechLang): T | undefined {
  const region = lang === 'pt' ? 'pt-br' : 'en-us'
  const norm = (v: T) => v.lang.toLowerCase().replace('_', '-')
  const pool = voices.filter((v) => norm(v).startsWith(lang))
  const score = (v: T) => (norm(v) === region ? 2 : 0) + (/google|natural|neural|enhanced|premium/i.test(v.name) ? 1 : 0)
  return [...pool].sort((a, b) => score(b) - score(a))[0]
}

/** "Salmos 23, versículo 1": digits and colons are read badly as they are. */
export const speechRef = (bookName: string, chapter: number, verse: number, lang: SpeechLang) =>
  lang === 'pt' ? `${bookName} ${chapter}, versículo ${verse}` : `${bookName} ${chapter}, verse ${verse}`

/** Text as it should be read: no stray numbering or brackets, one space between words. */
export const cleanForSpeech = (text: string) =>
  text.replace(/\[\d+\]|\(\d+\)/g, ' ').replace(/[“”«»]/g, '"').replace(/\s+/g, ' ').trim()

/** Which thing is being read right now (an id chosen by whoever started it), or null. */
export const useSpeech = create<{ playing: string | null }>(() => ({ playing: null }))

export function stopSpeaking() {
  if (!speechSupported()) return
  window.speechSynthesis.cancel()
  useSpeech.setState({ playing: null })
}

/** Read `parts` one after another with the phone's own voice. Starting something new stops what was playing. */
export function speak(id: string, parts: string[], lang: SpeechLang) {
  if (!speechSupported()) return
  const synth = window.speechSynthesis
  synth.cancel()
  const rate = speechRate(useSettings.getState().voiceSpeed)
  const voice = pickVoice(synth.getVoices(), lang)
  const texts = parts.map(cleanForSpeech).filter(Boolean)
  if (!texts.length) { useSpeech.setState({ playing: null }); return }
  useSpeech.setState({ playing: id })
  // Some phones swallow a speak() that comes straight after cancel(), so wait a moment.
  window.setTimeout(() => {
    texts.forEach((text, i) => {
      const u = new SpeechSynthesisUtterance(text)
      u.lang = voice?.lang ?? (lang === 'pt' ? 'pt-BR' : 'en-US')
      if (voice) u.voice = voice
      u.rate = rate
      const done = () => { if (i === texts.length - 1 && useSpeech.getState().playing === id) useSpeech.setState({ playing: null }) }
      u.onend = done
      u.onerror = done
      synth.speak(u)
    })
  }, 60)
}
