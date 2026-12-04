import { useEffect } from 'react'
import { useT } from '../lib/i18n'
import { guessLang, speak, speechSupported, stopSpeaking, useSpeech } from '../lib/speech'
import { useSettings } from '../store'

/** 🔊 reads the text aloud with the phone's voice; tap again to stop. Hidden where the browser can't speak. */
export default function ListenButton({ id, parts, className = '', label }: { id: string; parts: string[]; className?: string; label?: string }) {
  const t = useT()
  const uiLang = useSettings((s) => s.lang)
  const playing = useSpeech((s) => s.playing === id)
  // Leaving the page (or the thing being read) silences it.
  useEffect(() => () => { if (useSpeech.getState().playing === id) stopSpeaking() }, [id])
  if (!speechSupported()) return null
  const text = playing ? t('Stop') : label ?? t('Listen')
  return (
    <button
      type="button"
      onClick={(e) => { e.stopPropagation(); if (playing) stopSpeaking(); else speak(id, parts, guessLang(parts.join(' '), uiLang)) }}
      aria-label={text}
      aria-pressed={playing}
      title={text}
      className={`rounded-lg px-2 py-1 text-lg active:bg-line ${playing ? 'bg-blue-soft text-blue' : 'text-muted'} ${className}`}
    >
      {playing ? '⏹' : '🔊'}{label && !playing ? <span className="ml-1 text-sm font-extrabold">{label}</span> : null}
    </button>
  )
}
