import { useEffect, useState } from 'react'
import { loadIndex } from '../lib/bible'
import type { Memory } from '../lib/db'
import { useT } from '../lib/i18n'
import { LONG_LINK, buildShare, canShareText, encodeShare, shareFileName, type ShareMode } from '../lib/share'

/** Send one memory to a friend: a link, the phone's share menu, or a file. */
export default function ShareSheet({ memory, onClose }: { memory: Memory; onClose: () => void }) {
  const t = useT()
  const [free, setFree] = useState<boolean | null>(null) // may this translation's words be passed on?
  const [mode, setMode] = useState<ShareMode>('refs')
  const [link, setLink] = useState('')
  const [status, setStatus] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    loadIndex().then((list) => {
      if (!alive) return
      const ok = canShareText(list.find((i) => i.id === memory.translationId)?.license)
      setFree(ok)
      setMode(ok ? 'text' : 'refs')
    }).catch(() => alive && setFree(false))
    return () => { alive = false }
  }, [memory.translationId])

  useEffect(() => {
    if (free === null) return
    let alive = true
    void encodeShare(buildShare(memory, mode)).then((code) => alive && setLink(`${window.location.href.split('#')[0]}#/import?d=${code}`))
    return () => { alive = false }
  }, [memory, mode, free])

  const copy = async () => {
    try { await navigator.clipboard.writeText(link); setStatus(t('Link copied.')) }
    catch { setStatus(t('Could not copy. Press and hold the link below to copy it.')) }
  }
  const shareMenu = async () => {
    try { await navigator.share({ title: memory.title, text: t('A memory to learn by heart: {title}', { title: memory.title }), url: link }) } catch { /* cancelled */ }
  }
  const saveFile = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(buildShare(memory, mode))], { type: 'application/json' }))
    const a = document.createElement('a')
    a.href = url; a.download = shareFileName(memory.title)
    document.body.appendChild(a); a.click(); a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
    setStatus(t('File saved. Send it to your friend.'))
  }

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/50 sm:items-center" role="dialog" aria-modal="true" aria-label={t('Share this memory')}>
      <button className="absolute inset-0 cursor-default" aria-label={t('Close')} onClick={onClose} />
      <div className="card relative flex max-h-[90dvh] w-full max-w-md flex-col gap-4 overflow-y-auto rounded-b-none p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:rounded-b-2xl">
        <div className="flex items-center justify-between gap-2">
          <h2 className="min-w-0 truncate text-xl font-black">📤 {t('Share this memory')}</h2>
          <button onClick={onClose} className="text-2xl text-muted" aria-label={t('Close')}>✕</button>
        </div>
        <p className="text-sm text-muted">{t('Your friend can add it to their own memories. Your progress is not shared, and nothing of theirs is replaced.')}</p>

        {free === null ? <p className="text-muted">{t('Loading…')}</p> : (
          <>
            <div role="radiogroup" aria-label={t('What to send')} className="flex flex-col gap-2">
              {free && (
                <button role="radio" aria-checked={mode === 'text'} onClick={() => setMode('text')} className={`card p-3 text-left ${mode === 'text' ? 'card-selected' : ''}`}>
                  <span className="block font-extrabold">{t('With the verses’ text')}</span>
                  <span className="block text-sm text-muted">{t('Works on any phone, whatever Bible they have.')}</span>
                </button>
              )}
              <button role="radio" aria-checked={mode === 'refs'} onClick={() => setMode('refs')} className={`card p-3 text-left ${mode === 'refs' ? 'card-selected' : ''}`}>
                <span className="block font-extrabold">{t('References only')}</span>
                <span className="block text-sm text-muted">{t('Chunks, names and emojis. Your friend’s app fills in the words from their own Bible.')}</span>
              </button>
              {!free && <p className="text-sm text-muted">{t('The text of this translation can’t be passed on, so only references are sent. Edits you made to verses are not included.')}</p>}
            </div>

            {link.length > LONG_LINK && <p className="card bg-gold/20 p-3 text-sm">{t('This link is long and some chat apps may cut it. Sending the file is safer.')}</p>}
            <div className="flex flex-wrap gap-2 [&>*]:flex-1">
              <button className="btn btn-blue !px-3 !text-sm" disabled={!link} onClick={() => void copy()}>🔗 {t('Copy link')}</button>
              {typeof navigator.share === 'function' && <button className="btn !px-3 !text-sm" disabled={!link} onClick={() => void shareMenu()}>📤 {t('Share…')}</button>}
              <button className="btn btn-ghost !px-3 !text-sm" onClick={saveFile}>💾 {t('Save file')}</button>
            </div>
            {status && <p role="status" className="text-sm text-green-dark">{status}</p>}
            {link && status === t('Could not copy. Press and hold the link below to copy it.') && (
              <textarea readOnly value={link} rows={3} className="w-full rounded-xl border-2 border-line bg-surface p-2 text-xs" onFocus={(e) => e.target.select()} aria-label={t('Link')} />
            )}
          </>
        )}
      </div>
    </div>
  )
}
