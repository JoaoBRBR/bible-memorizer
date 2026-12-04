import { pauseGoalTracking } from './goal'
import { cleanTranslationName } from './names'
import { db, type Attempt, type CardRecord, type ChunkProgress, type CoachState, type ExamResult, type GoalDay, type MarkRecord, type Memory } from './db'

export const BACKUP_APP = 'memorizer'
export const BACKUP_VERSION = 1

export type BackupError = 'not-backup' | 'newer' | 'damaged'

export interface Backup {
  app: typeof BACKUP_APP
  version: number
  exportedAt: number
  memories: Memory[]
  attempts: Attempt[]
  progress: ChunkProgress[]
  cards: CardRecord[]
  coach: CoachState[]
  /** Missing in files made before marks existed. */
  marks?: MarkRecord[]
  /** Missing in files made before the final test existed. */
  exams?: ExamResult[]
  /** Days the daily goal was reached. Missing in older files. */
  goalDays?: GoalDay[]
}

const TABLES = ['memories', 'attempts', 'progress', 'cards', 'coach', 'marks', 'exams', 'goalDays'] as const

export async function exportBackup(): Promise<Backup> {
  const [memories, attempts, progress, cards, coach, marks, exams, goalDays] = await Promise.all(TABLES.map((t) => db[t].toArray()))
  return {
    app: BACKUP_APP, version: BACKUP_VERSION, exportedAt: Date.now(),
    memories: memories as Memory[], attempts: attempts as Attempt[], progress: progress as ChunkProgress[],
    cards: cards as CardRecord[], coach: coach as CoachState[], marks: marks as MarkRecord[], exams: exams as ExamResult[], goalDays: goalDays as GoalDay[],
  }
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

/** Check that parsed JSON is a usable backup. Returns the backup, or a reason code. */
export function validateBackup(raw: unknown): { ok: true; backup: Backup } | { ok: false; error: BackupError } {
  if (!isObj(raw) || raw.app !== BACKUP_APP) return { ok: false, error: 'not-backup' }
  if (typeof raw.version !== 'number' || raw.version > BACKUP_VERSION) return { ok: false, error: 'newer' }
  for (const t of TABLES) {
    const rows = (t === 'marks' || t === 'exams' || t === 'goalDays') && raw[t] === undefined ? [] : raw[t] // older backups lack these
    if (!Array.isArray(rows) || !rows.every((r) => isObj(r) && typeof r.id === 'string')) {
      return { ok: false, error: 'damaged' }
    }
  }
  const memoriesOk = (raw.memories as Record<string, unknown>[]).every(
    (m) => typeof m.title === 'string' && Array.isArray(m.chunks) && m.chunks.every(
      (c) => isObj(c) && typeof c.title === 'string' && Array.isArray(c.segments) && c.segments.every(
        (s) => isObj(s) && typeof s.id === 'string' && typeof s.text === 'string' && typeof s.original === 'string',
      ),
    ),
  )
  if (!memoriesOk) return { ok: false, error: 'damaged' }
  return { ok: true, backup: raw as unknown as Backup }
}

/** JSON turns the Dates inside FSRS cards into strings; turn them back. */
function reviveCards(cards: CardRecord[]): CardRecord[] {
  return cards.map((c) => ({
    ...c,
    card: {
      ...c.card,
      due: new Date(c.card.due),
      ...(c.card.last_review ? { last_review: new Date(c.card.last_review) } : {}),
    },
  }))
}

/** Replace everything on this device with the backup. All or nothing. */
export async function importBackup(backup: Backup): Promise<void> {
  pauseGoalTracking(true)
  try { await restore(backup) } finally { pauseGoalTracking(false) }
}

async function restore(backup: Backup): Promise<void> {
  backup = { ...backup, memories: backup.memories.map((m) => ({ ...m, translationName: cleanTranslationName(m.translationName) })), cards: reviveCards(backup.cards), marks: backup.marks ?? [], exams: backup.exams ?? [], goalDays: backup.goalDays ?? [] }
  await db.transaction('rw', TABLES.map((t) => db[t]), async () => {
    for (const t of TABLES) {
      await db[t].clear()
      await (db[t] as typeof db.memories).bulkAdd(backup[t] as never[])
    }
  })
}

export const backupFileName = (d = new Date()) => {
  const p = (n: number) => String(n).padStart(2, '0')
  return `memorizer-backup-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}.json`
}

export function downloadBackup(backup: Backup) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(backup)], { type: 'application/json' }))
  const a = document.createElement('a')
  a.href = url
  a.download = backupFileName()
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
