import { useEffect, useState } from 'react'
import { getVerses, loadIndex, loadTranslation, type TranslationInfo } from '../lib/bible'
import type { Memory, Segment } from '../lib/db'
import { isEdited, revertSegment, saveSegmentEdit } from '../lib/edit'
import { useT } from '../lib/i18n'

/**
 * Edit one verse: type your own wording, or take the verse from another translation (collage).
 * Changing the words resets that verse's progress, because it is a different text now.
 */
export default function VerseEditor({ memory, seg, onClose }: { memory: Memory; seg: Segment; onClose: () => void }) {
  const t = useT()
  const [text, setText] = useState(seg.text)
  const [source, setSource] = useState<string | undefined>(seg.source)
  const [infos, setInfos] = useState<TranslationInfo[]>([])
  const [loading, setLoading] = useState<string | null>(null)
  const [missing, setMissing] = useState<string | null>(null)

  useEffect(() => { loadIndex().then(setInfos).catch(() => setInfos([])) }, [])

  const pick = async (info: TranslationInfo) => {
    setLoading(info.id); setMissing(null)
    try {
      const tr = await loadTranslation(info.id)
      const found = getVerses(tr, seg.bookId, seg.chapter).find((v) => v.n === seg.verse)
      if (found) { setText(found.text); setSource(info.name) } else setMissing(info.name)
    } catch { setMissing(info.name) } finally { setLoading(null) }
  }

  const changed = text.trim() !== seg.text || (text.trim() === seg.text && source !== seg.source)
  const wordsChange = text.trim() !== seg.text

  const save = async () => {
    await saveSegmentEdit(memory.id, seg.id, { text, source })
    onClose()
  }
  const revert = async () => { await revertSegment(memory, seg.id); onClose() }

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/50 sm:items-center" role="dialog" aria-modal="true" aria-label={t('Edit verse')}>
      <button className="absolute inset-0 cursor-default" aria-label={t('Close')} onClick={onClose} />
      <div className="card relative flex max-h-[92dvh] w-full max-w-lg flex-col gap-4 overflow-y-auto rounded-b-none p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:rounded-b-2xl">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-black">✏️ {memory.bookName} {seg.chapter}:{seg.verse}</h2>
          <button onClick={onClose} className="text-2xl text-muted" aria-label={t('Close')}>✕</button>
        </div>

        <section className="flex flex-col gap-2">
          <h3 className="text-sm uppercase tracking-widest text-muted">{t('Use this verse from')}</h3>
          <div className="flex flex-wrap gap-2">
            {infos.map((i) => (
              <button key={i.id} onClick={() => void pick(i)} disabled={loading !== null} className={`card px-3 py-1.5 text-sm ${source === i.name ? 'card-selected text-blue' : ''}`}>
                {loading === i.id ? '…' : i.name}
              </button>
            ))}
          </div>
          {missing && <p className="text-sm text-red">{t('{name} has no such verse.', { name: missing })}</p>}
        </section>

        <section className="flex flex-col gap-2">
          <h3 className="text-sm uppercase tracking-widest text-muted">{t('Text')}</h3>
          <textarea
            value={text}
            onChange={(e) => { setText(e.target.value); setSource(undefined) }}
            rows={5}
            className="w-full rounded-xl border-2 border-line bg-surface p-3 text-lg leading-7"
            aria-label={t('Text')}
          />
          {wordsChange && <p className="text-sm text-gold">{t('The words changed, so this verse starts again as new.')}</p>}
        </section>

        <div className="flex flex-wrap items-center gap-2">
          {isEdited(seg) && <button className="btn btn-ghost !text-sm" onClick={() => void revert()}>↺ {t('Back to original')}</button>}
          <button className="btn ml-auto" disabled={!changed || text.trim() === ''} onClick={() => void save()}>{t('Save')}</button>
        </div>
      </div>
    </div>
  )
}
