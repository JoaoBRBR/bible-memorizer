import { useRef, useState } from 'react'
import { useT } from '../lib/i18n'
import { addUserBible, parseBibleFile, removeUserBible, useUserBibles } from '../lib/userBibles'

/** Add a Bible text from a file. It is kept only on this device, and is not part of the backup. */
export default function MyTextsSection() {
  const t = useT()
  const input = useRef<HTMLInputElement>(null)
  const texts = useUserBibles()
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)

  const add = async (file: File) => {
    const guess = file.name.replace(/\.json$/i, '')
    const name = window.prompt(t('Name for this text'), guess)
    if (name === null) return
    const parsed = parseBibleFile(await file.text(), name)
    if (!parsed.ok) {
      setMessage({ ok: false, text: parsed.error === 'not-json' ? t('This file is not valid JSON.') : t('This file does not look like a Bible: expected a list of 66 books with chapters of verses.') })
      return
    }
    try {
      await addUserBible(parsed.translation)
      setMessage({ ok: true, text: t('Added “{name}”. You can pick it when you browse the Bible.', { name: parsed.translation.name }) })
    } catch {
      setMessage({ ok: false, text: t('Could not save this text on the device.') })
    }
  }

  const remove = async (id: string, name: string) => {
    if (!confirm(t('Remove “{name}” from this device? Memories you already made keep their verses.', { name }))) return
    await removeUserBible(id)
  }

  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-sm uppercase tracking-widest text-muted">{t('My Bible texts')}</h3>
      <p className="text-sm text-muted">{t('Add a Bible file (JSON, 66 books). It stays on this device only and is not included in backups.')}</p>
      {texts?.map((x) => (
        <div key={x.id} className="card flex items-center justify-between gap-2 p-2 pl-3">
          <span className="min-w-0 truncate font-extrabold">{x.name}</span>
          <button className="px-2 text-red" onClick={() => void remove(x.id, x.name)} aria-label={t('Remove')}>🗑</button>
        </div>
      ))}
      <button className="btn btn-ghost self-start !text-sm" onClick={() => input.current?.click()}>＋ {t('Add a Bible file')}</button>
      <input
        ref={input} type="file" accept="application/json,.json" className="hidden"
        onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void add(f) }}
      />
      {message && <p role="status" className={`text-sm ${message.ok ? 'text-green-dark' : 'text-red'}`}>{message.text}</p>}
    </section>
  )
}
