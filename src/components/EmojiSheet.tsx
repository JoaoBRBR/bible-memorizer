import { useState } from 'react'
import { ICONS } from './IconPicker'
import EmojiBrowser from './EmojiBrowser'
import { useT } from '../lib/i18n'

/** Choose an emoji for one word: quick picks, the full list, or none. */
export default function EmojiSheet({ word, value, onPick, onClose }: {
  word: string
  value: string | undefined
  onPick: (emoji: string | undefined) => void
  onClose: () => void
}) {
  const t = useT()
  const [browsing, setBrowsing] = useState(false)
  const done = (e: string | undefined) => { onPick(e); onClose() }
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/50 sm:items-center" role="dialog" aria-modal="true" aria-label={t('Emoji for “{word}”', { word })}>
      <button className="absolute inset-0 cursor-default" aria-label={t('Close')} onClick={onClose} />
      <div className="card relative flex w-full max-w-md flex-col gap-3 rounded-b-none p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:rounded-b-2xl">
        <div className="flex items-center justify-between">
          <h2 className="min-w-0 truncate text-xl font-black">{value ?? '🙂'} {t('Emoji for “{word}”', { word })}</h2>
          <button onClick={onClose} className="text-2xl text-muted" aria-label={t('Close')}>✕</button>
        </div>
        <div className="grid grid-cols-6 gap-1">
          {ICONS.map((e) => (
            <button key={e} type="button" onClick={() => done(e)} className={`rounded-xl py-1.5 text-2xl ${e === value ? 'bg-blue-soft' : 'hover:bg-snow'}`}>{e}</button>
          ))}
        </div>
        <button type="button" onClick={() => setBrowsing(true)} className="rounded-xl py-1.5 text-sm font-extrabold text-blue hover:bg-snow">🔍 {t('Browse more…')}</button>
        {value && <button type="button" onClick={() => done(undefined)} className="rounded-xl py-1.5 text-sm text-red hover:bg-snow">{t('Remove emoji')}</button>}
      </div>
      {browsing && <EmojiBrowser onClose={() => setBrowsing(false)} onPick={(e) => done(e)} />}
    </div>
  )
}
