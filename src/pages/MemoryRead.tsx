import type { Memory, Segment } from '../lib/db'
import ListenButton from '../components/ListenButton'
import VerseWords from '../components/VerseWords'
import { isEdited } from '../lib/edit'
import { guessLang, speechRef } from '../lib/speech'
import { hasEmojis } from '../lib/wordEmoji'
import { useSettings } from '../store'
import { useT } from '../lib/i18n'

/** Verse number to show: "5:3" at the start of a chunk or when the chapter changes, otherwise just "4". */
export function verseLabel(seg: Pick<Segment, 'chapter' | 'verse'>, prev: Pick<Segment, 'chapter'> | undefined): string {
  return !prev || prev.chapter !== seg.chapter ? `${seg.chapter}:${seg.verse}` : `${seg.verse}`
}

/** Plain reading view: each section's title, then its verses as running text. */
export default function MemoryRead({ memory }: { memory: Memory }) {
  const t = useT()
  const uiLang = useSettings((s) => s.lang)
  return (
    <article className="flex flex-col gap-8 pb-6">
      {memory.chunks.map((chunk) => (
        <section key={chunk.id}>
          <h2 className="mb-2 flex items-center gap-1 text-lg font-black">
            <span className="min-w-0 flex-1">{chunk.icon && <span className="mr-2">{chunk.icon}</span>}{chunk.title}</span>
            {chunk.segments.length > 0 && (
              <ListenButton
                id={`read:${chunk.id}`}
                parts={[
                  speechRef(memory.bookName, chunk.segments[0].chapter, chunk.segments[0].verse, guessLang(chunk.segments.map((x) => x.text).join(' '), uiLang)),
                  ...chunk.segments.map((x) => x.text),
                ]}
              />
            )}
          </h2>
          <p className={`text-lg ${chunk.segments.some(hasEmojis) ? 'leading-10' : 'leading-8'}`}>
            {chunk.segments.map((seg, i) => (
              <span key={seg.id}>
                <sup className="mr-1 text-xs font-black text-blue">{verseLabel(seg, chunk.segments[i - 1])}</sup>
                {isEdited(seg) && <span className="mr-1 text-sm text-gold" title={t('Edited')} aria-label={t('Edited')}>✎</span>}
                <VerseWords seg={seg} size="small" />{' '}
              </span>
            ))}
          </p>
        </section>
      ))}
    </article>
  )
}
