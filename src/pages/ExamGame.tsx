import { useLiveQuery } from 'dexie-react-hooks'
import { useRef, useState } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { Link } from '../lib/nav'
import { exitTarget } from '../lib/navPlan'
import { db, newId, type Memory } from '../lib/db'
import { EXAM_PASS, SPOT_COUNT, canTakeExam, examOutcome, examStatus, examUnlocked, gradeAnswer, pickSpots, type ExamMode, type Spot } from '../lib/exam'
import { FREE_HINTS, HINT_COST, extraHints, hintPenalty, maskedWord, maxHints, revealedAfter, scoreWithHints } from '../lib/examHints'
import { answerInputProps } from '../lib/inputProps'
import { useT } from '../lib/i18n'
import { useChunkInfos } from '../lib/learning'
import { EndSound } from '../lib/sound'
import { WordWithEmoji } from '../components/VerseWords'
import { emojiForVisibleWord } from '../lib/emojiCue'
import { emojiAt, wordTokens } from '../lib/wordEmoji'
import { useSettings } from '../store'

type Step =
  | { kind: 'spot'; spot: Spot; expected: string; label: string; chunkTitle: string }
  | { kind: 'run'; expected: string; label: string; icon?: string }

interface Item { part: 'spot' | 'run'; label: string; score: number; expected: string; typed: string; words: number; hints: number }

const wordCount = (s: string) => s.split(/\s+/).filter(Boolean).length
const pct = (x: number) => `${Math.round(x * 100)}%`

export type Practice = 'spots' | 'all' | null

export default function ExamGame() {
  const { id = '' } = useParams()
  const sp = useSearchParams()[0].get('practice')
  const practice: Practice = sp === 'spots' || sp === 'all' ? sp : null
  const t = useT()
  const lang = useSettings((s) => s.lang)
  const memory = useLiveQuery(() => db.memories.get(id).then((m) => m ?? null), [id])
  const exams = useLiveQuery(() => db.exams.where('memoryId').equals(id).toArray(), [id])
  const infos = useChunkInfos(id)

  if (memory === undefined || exams === undefined || infos === undefined) return <p className="text-muted">{t('Loading…')}</p>
  if (!memory) return (
    <div className="flex flex-col gap-3"><Link to="/memories" className="text-blue">← {t('My memories')}</Link><p className="text-red">{t('Memory not found.')}</p></div>
  )

  // Practice: the same questions any time, saved nowhere, no gates.
  if (practice) return <Exam memory={memory} practice={practice} />

  const unlocked = examUnlocked(infos.map((i) => i.cleared))
  const status = examStatus(exams)
  const back = <Link to={exitTarget(memory.id)} className="text-blue">← {memory.title}</Link>
  const date = (ms: number) => new Date(ms).toLocaleDateString(lang === 'pt' ? 'pt-BR' : 'en')

  if (!unlocked) return <div className="flex flex-col gap-3">{back}<p className="text-muted">{t('The final test opens when every chunk has been cleared on the Path.')}</p></div>
  if (status.state === 'passed') return (
    <div className="flex flex-col gap-3">{back}<p className="text-muted">{t('You passed on {date}. The next test opens on {next}.', { date: date(status.lastPassAt), next: date(status.dueAt) })}</p></div>
  )
  if (!canTakeExam(unlocked, status)) return <div className="flex flex-col gap-3">{back}<p className="text-muted">{t('You already took the test today. Come back tomorrow.')}</p></div>

  return <Exam memory={memory} />
}

function Exam({ memory, practice = null }: { memory: Memory; practice?: Practice }) {
  const t = useT()
  const startedAt = useRef(Date.now())
  const emojiMode = useSettings((s) => s.emojiMode)
  const [mode, setMode] = useState<ExamMode>('full')
  const [steps, setSteps] = useState<Step[] | null>(null)
  const [answers, setAnswers] = useState<string[]>([])
  const [hints, setHints] = useState<number[]>([])
  const [seed] = useState(() => crypto.randomUUID()) // makes the random hint word differ between tests
  const [i, setI] = useState(0)
  const [result, setResult] = useState<{ items: Item[]; outcome: ReturnType<typeof examOutcome> } | null>(null)

  const start = () => {
    const spots = pickSpots(memory.chunks, SPOT_COUNT).map((spot): Step => ({
      kind: 'spot', spot, expected: spot.seg.text, label: `${memory.bookName} ${spot.seg.chapter}:${spot.seg.verse}`,
      chunkTitle: memory.chunks.find((c) => c.id === spot.chunkId)?.title ?? '',
    }))
    const runs = practice === 'spots' ? [] : memory.chunks.map((c): Step => ({ kind: 'run', expected: c.segments.map((s) => s.text).join(' '), label: c.title, icon: c.icon }))
    const all = [...spots, ...runs]
    setSteps(all); setAnswers(all.map(() => '')); setHints(all.map(() => 0)); setI(0); startedAt.current = Date.now()
  }

  const finish = async (final: string[]) => {
    if (!steps) return
    const items: Item[] = steps.map((s, k) => ({
      part: s.kind, label: s.label, expected: s.expected, typed: final[k], hints: hints[k],
      score: scoreWithHints(gradeAnswer(mode, s.expected, final[k]), hints[k]), words: wordCount(s.expected),
    }))
    const outcome = examOutcome(items.filter((x) => x.part === 'spot'), items.filter((x) => x.part === 'run'))
    setResult({ items, outcome })
    if (practice) return // practice leaves no trace
    const now = Date.now()
    await db.exams.add({ id: newId(), memoryId: memory.id, at: now, mode, spotScore: outcome.spotScore, runScore: outcome.runScore, score: outcome.score, passed: outcome.passed })
    // Counts as a game today, for the streak and the daily goal.
    await db.attempts.add({
      id: newId(), memoryId: memory.id, chunkId: memory.chunks[0].id, game: 'exam', accuracy: outcome.score, wpm: 0,
      durationMs: now - startedAt.current, hinted: false, words: items.reduce((n, x) => n + x.words, 0), at: now,
    })
  }

  const header = (
    <div className="flex items-center gap-3">
      <Link to={exitTarget(memory.id)} className="text-2xl text-muted" aria-label={t('Close')}>✕</Link>
      <p className="text-sm uppercase tracking-widest text-muted">{practice === 'spots' ? `📍 ${t('Spot checks')}` : `🏁 ${t('Final test')}`}{practice ? ` · ${t('practice')}` : ''}</p>
    </div>
  )

  // ——— results
  if (result) {
    const { outcome, items } = result
    const ok = practice === 'spots' ? outcome.spotScore >= EXAM_PASS : outcome.passed
    return (
      <div className="flex flex-col gap-4 pb-32">
        <EndSound passed={ok} trophy={!practice && outcome.passed} />
        {header}
        <div className={`card flex flex-col items-center gap-1 p-5 text-center ${ok ? 'bg-green-soft' : 'bar-bad'}`}>
          <div className="text-6xl" aria-hidden>{ok ? (practice ? '🌟' : '👑') : '💪'}</div>
          <h1 className="text-2xl font-black">{ok ? t('You remember it!') : t('Not yet')}</h1>
          <p className="text-3xl font-black">{pct(practice === 'spots' ? outcome.spotScore : outcome.score)}</p>
          <p className="text-sm text-muted">
            {practice === 'spots'
              ? `${t('Verses by reference')}: ${pct(outcome.spotScore)}`
              : `${t('Verses by reference')}: ${pct(outcome.spotScore)} · ${t('Whole memory')}: ${pct(outcome.runScore)} · ${t('Needs {n} in each', { n: pct(EXAM_PASS) })}`}
          </p>
          {practice && <p className="text-sm font-bold text-blue">{t('This was practice: nothing was saved.')}</p>}
          <p className="text-sm text-muted">{mode === 'full' ? t('Typed in full') : t('First letters')}</p>
        </div>
        {!ok && <p className="text-muted">{practice ? t('Practise the parts below, then try again.') : t('Practise the parts below, then try again tomorrow.')}</p>}
        <ul className="flex flex-col gap-2">
          {items.map((it, k) => (
            <li key={k} className={`card p-3 ${it.score >= EXAM_PASS ? '' : '!border-gold'}`}>
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-extrabold">{it.part === 'spot' ? '📍' : '📜'} {it.label}</span>
                <span className={`font-black ${it.score >= EXAM_PASS ? 'text-green-dark' : 'text-red'}`}>{pct(it.score)}</span>
              </div>
              {it.hints > 0 && (
                <p className="text-sm text-muted">
                  💡 {t(it.hints === 1 ? '{n} hint' : '{n} hints', { n: it.hints })}
                  {extraHints(it.hints) > 0 && ` · ${t('more than the free ones: counted as not known (−{n})', { n: pct(hintPenalty(it.hints)) })}`}
                </p>
              )}
              {it.score < EXAM_PASS && <p className="mt-1 text-sm text-muted">{it.expected}</p>}
            </li>
          ))}
        </ul>
        <div className="fixed inset-x-0 bottom-[var(--kb-inset,0px)] z-10 border-t-2 border-line bg-surface px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4">
          <div className="mx-auto flex max-w-2xl gap-3">
            <Link to={exitTarget(memory.id)} className="btn flex-1">{t('Done')}</Link>
          </div>
        </div>
      </div>
    )
  }

  // ——— intro
  if (!steps) {
    return (
      <div className="flex flex-col gap-4 pb-32">
        {header}
        <h1 className="text-2xl font-black">{memory.title}</h1>
        <div className="card flex flex-col gap-3 p-4">
          <p className="font-extrabold">{practice ? t('Try it as it will be in the test.') : t('Prove that you remember it. No hints, no peeking, nothing shown.')}</p>
          <ol className="list-decimal pl-5 text-sm text-muted">
            <li>{t('Verses by reference: {n} verses from different places. You get the reference and the title of its chunk, with 3 free hints. More hints take points off.', { n: Math.min(SPOT_COUNT, memory.chunks.reduce((n, c) => n + c.segments.length, 0)) })}</li>
            {practice !== 'spots' && <li>{t('The whole memory: chunk by chunk, from the title of each one.')}</li>}
          </ol>
          {practice ? (
            <p className="text-sm font-bold text-blue">{t('Practice: the same questions, but nothing is saved and it does not count as the test.')}</p>
          ) : (
            <p className="text-sm text-muted">{t('You pass with {n} or more in both parts. One try a day.', { n: pct(EXAM_PASS) })}</p>
          )}
        </div>
        <section className="flex flex-col gap-2" role="radiogroup" aria-label={t('How do you want to answer?')}>
          <h2 className="text-sm uppercase tracking-widest text-muted">{t('How do you want to answer?')}</h2>
          {([['full', '⌨️', 'Type every word'], ['letters', '🔤', 'Type only the first letters']] as const).map(([m, icon, label]) => (
            <button key={m} role="radio" aria-checked={mode === m} onClick={() => setMode(m)} className={`card flex items-center gap-3 p-3 text-left ${mode === m ? 'card-selected' : ''}`}>
              <span className="text-2xl" aria-hidden>{icon}</span>
              <span className="font-extrabold">{m === 'full' ? t('Type every word') : t('Type only the first letters')}</span>
            </button>
          ))}
          <p className="text-sm text-muted">{t('Your result shows which way you answered.')}</p>
        </section>
        <div className="fixed inset-x-0 bottom-[var(--kb-inset,0px)] z-10 border-t-2 border-line bg-surface px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4">
          <div className="mx-auto flex max-w-2xl gap-3"><button className="btn w-full !py-3.5 !text-lg" onClick={start}>▶ {t('Start the test')}</button></div>
        </div>
      </div>
    )
  }

  // ——— the questions
  const step = steps[i]
  const last = i === steps.length - 1
  const spotsTotal = steps.filter((s) => s.kind === 'spot').length
  const part = step.kind === 'spot'
    ? t('Part 1 · verse {a} of {b}', { a: i + 1, b: spotsTotal })
    : t('Part 2 · chunk {a} of {b}', { a: i - spotsTotal + 1, b: steps.length - spotsTotal })
  const setAnswer = (v: string) => setAnswers((a) => a.map((x, k) => (k === i ? v : x)))
  const next = () => { if (last) void finish(answers); else setI(i + 1) }

  return (
    <div className="flex flex-col gap-4 pb-44">
      {header}
      <div className="h-3 overflow-hidden rounded-full bg-line"><div className="h-full rounded-full bg-green transition-all" style={{ width: `${(i / steps.length) * 100}%` }} /></div>
      <p className="text-sm font-black text-blue">{part}</p>
      <div className="card flex flex-col items-center gap-1 p-5 text-center">
        <p className="text-sm uppercase tracking-widest text-muted">{step.kind === 'spot' ? t('Say this verse') : t('Say this chunk')}</p>
        <p className="text-2xl font-black">{step.kind === 'run' && step.icon && <span className="mr-2">{step.icon}</span>}{step.label}</p>
        {step.kind === 'spot' && step.chunkTitle && <p className="text-sm text-muted">📜 {step.chunkTitle}</p>}
      </div>
      {step.kind === 'spot' && (() => {
        const tokens = step.expected.split(/\s+/).filter(Boolean)
        const hintSeed = `${seed}:${step.spot.seg.id}`
        const used = hints[i]
        const shown = revealedAfter(tokens, hintSeed, used)
        const left = Math.max(0, FREE_HINTS - used)
        // Your own emojis join the third free hint: they show above the blanks they belong to.
        const toks = wordTokens(step.expected)
        const showEmojis = used >= FREE_HINTS && emojiForVisibleWord(emojiMode)
        const none = used >= maxHints(tokens, hintSeed)
        return (
          <div className="flex flex-col gap-2">
            {used > 0 && (
              <p className="card flex flex-wrap gap-x-2 gap-y-1 bg-blue-soft p-3 text-lg leading-10 text-blue" aria-label={t('Hints')}>
                {tokens.map((w, k) => (
                  <span key={k} className={`tracking-wider ${shown[k] === 'full' ? 'font-black' : ''}`}><WordWithEmoji word={maskedWord(w, shown[k])} emoji={showEmojis ? emojiAt(step.spot.seg, toks[k]?.index ?? null) : undefined} /></span>
                ))}
              </p>
            )}
            <div className="flex items-center justify-between gap-3">
              <button className="btn btn-ghost !px-3 !py-2 !text-sm" disabled={none} onClick={() => setHints((h) => h.map((x, k) => (k === i ? x + 1 : x)))}>
                💡 {t('Hint')} · {left > 0 ? t('{n} free', { n: left }) : `−${pct(HINT_COST)}`}
              </button>
              {used >= FREE_HINTS && <span className="text-sm font-bold text-gold">{t('Free hints used: more cost points')}</span>}
            </div>
          </div>
        )
      })()}
      <textarea
        key={i}
        value={answers[i]}
        onChange={(e) => setAnswer(e.target.value)}
        rows={step.kind === 'spot' ? 4 : 8}
        {...answerInputProps}
        placeholder={mode === 'full' ? t('Type it from memory…') : t('Type the first letter of each word…')}
        aria-label={t('Your answer')}
        className="card w-full resize-none p-3 text-lg font-bold focus:border-blue focus:outline-none"
      />
      <div className="fixed inset-x-0 bottom-[var(--kb-inset,0px)] z-10 border-t-2 border-line bg-surface px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4">
        <div className="mx-auto flex max-w-2xl gap-3">
          <button className="btn w-full !py-3.5 !text-lg" onClick={next}>{last ? t('Finish the test') : t('Next')}</button>
        </div>
      </div>
    </div>
  )
}
