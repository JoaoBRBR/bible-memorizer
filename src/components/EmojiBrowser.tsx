import { useEffect, useMemo, useState } from 'react'
import { loadEmojis, searchEmojis, type EmojiData } from '../lib/emojis'
import { useT } from '../lib/i18n'
import { useSettings } from '../store'

/** Every emoji there is, with a search box. Opens over everything; picking one closes it. */
export default function EmojiBrowser({ onPick, onClose }: { onPick: (emoji: string) => void; onClose: () => void }) {
  const t = useT()
  const lang = useSettings((s) => s.lang)
  const [data, setData] = useState<EmojiData | null>(null)
  const [failed, setFailed] = useState(false)
  const [query, setQuery] = useState('')
  const [group, setGroup] = useState<number | null>(null)

  useEffect(() => {
    let alive = true
    loadEmojis(lang).then((d) => { if (alive) { setData(d); setGroup(d.groups[0]?.id ?? null) } }).catch(() => alive && setFailed(true))
    return () => { alive = false }
  }, [lang])

  const shown = useMemo(() => {
    if (!data) return []
    if (query.trim()) return searchEmojis(data.items, query)
    return data.items.filter((i) => i.group === group)
  }, [data, query, group])

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center" role="dialog" aria-modal="true" aria-label={t('All emojis')}>
      <button className="absolute inset-0 cursor-default" aria-label={t('Close')} onClick={onClose} />
      <div className="card relative flex h-[85dvh] w-full max-w-lg flex-col gap-3 rounded-b-none p-4 sm:rounded-b-2xl">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-black">{t('All emojis')}</h2>
          <button onClick={onClose} className="text-2xl text-muted" aria-label={t('Close')}>✕</button>
        </div>
        <input
          value={query} onChange={(e) => setQuery(e.target.value)}
          type="search" enterKeyHint="search" autoComplete="off" autoCorrect="off" spellCheck={false} name="emoji-search"
          placeholder={t('Search emojis…')} aria-label={t('Search emojis…')}
          className="card w-full bg-surface p-3"
        />
        {data && !query.trim() && (
          <div className="-mx-1 flex gap-1 overflow-x-auto pb-1" role="tablist">
            {data.groups.map((g) => (
              <button
                key={g.id} role="tab" aria-selected={g.id === group} onClick={() => setGroup(g.id)}
                className={`shrink-0 whitespace-nowrap rounded-lg px-2.5 py-1 text-sm ${g.id === group ? 'bg-blue text-white' : 'text-muted'}`}
              >
                {g.label}
              </button>
            ))}
          </div>
        )}
        <div className="min-h-0 flex-1 overflow-y-auto">
          {failed ? (
            <p className="p-4 text-center text-red">{t('Could not load the emojis. Check your connection and try again.')}</p>
          ) : !data ? (
            <p className="p-4 text-center text-muted">{t('Loading…')}</p>
          ) : shown.length === 0 ? (
            <p className="p-4 text-center text-muted">{t('No emoji found.')}</p>
          ) : (
            <div className="grid grid-cols-7 gap-1">
              {shown.map((e) => (
                <button key={e.emoji} title={e.label} aria-label={e.label} onClick={() => onPick(e.emoji)} className="rounded-xl py-1.5 text-2xl active:bg-blue-soft hover:bg-snow">
                  {e.emoji}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
