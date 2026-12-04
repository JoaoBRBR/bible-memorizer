import { useRef, useState } from 'react'
import { backfillGoalDays } from '../lib/goal'
import { downloadBackup, exportBackup, importBackup, validateBackup, type BackupError } from '../lib/backup'
import { useT } from '../lib/i18n'

/** Export everything to a JSON file, or replace everything from one. */
export default function BackupSection() {
  const t = useT()
  const input = useRef<HTMLInputElement>(null)
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)

  const errorText = (e: BackupError) =>
    e === 'newer' ? t('This backup comes from a newer version of Memorizer.')
      : e === 'damaged' ? t('The backup file is damaged.')
      : t('This is not a Memorizer backup file.')

  const doExport = async () => {
    downloadBackup(await exportBackup())
    setMessage({ ok: true, text: t('Backup saved. Keep the file somewhere safe.') })
  }

  const doImport = async (file: File) => {
    let raw: unknown
    try { raw = JSON.parse(await file.text()) } catch { setMessage({ ok: false, text: t('The backup file is damaged.') }); return }
    const v = validateBackup(raw)
    if (!v.ok) { setMessage({ ok: false, text: errorText(v.error) }); return }
    const n = v.backup.memories.length
    if (!confirm(t('Replace everything on this device with this backup ({n} memories)? What is here now will be lost. Export first if you want to keep it.', { n }))) return
    try {
      await importBackup(v.backup)
      void backfillGoalDays()
      setMessage({ ok: true, text: t('Backup restored.') })
    } catch {
      setMessage({ ok: false, text: t('Could not restore the backup. Nothing was changed.') })
    }
  }

  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-sm uppercase tracking-widest text-muted">{t('Backup')}</h3>
      <p className="text-sm text-muted">{t('Move your memories and progress between devices with a file.')}</p>
      <div className="flex gap-2">
        <button className="btn btn-blue flex-1 !px-2 !text-sm" onClick={() => void doExport()}>⬇ {t('Export')}</button>
        <button className="btn btn-ghost flex-1 !px-2 !text-sm" onClick={() => input.current?.click()}>⬆ {t('Import')}</button>
        <input
          ref={input} type="file" accept="application/json,.json" className="hidden"
          onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void doImport(f) }}
        />
      </div>
      {message && <p role="status" className={`text-sm ${message.ok ? 'text-green-dark' : 'text-red'}`}>{message.text}</p>}
    </section>
  )
}
