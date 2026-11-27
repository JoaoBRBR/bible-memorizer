import type { Streak } from '../lib/streak'
import { useT } from '../lib/i18n'
import { useSettings } from '../store'

/** The streak, big and obvious: flame + number of days, the last 7 days, and a nudge. */
export default function StreakCard({ streak }: { streak: Streak }) {
  const t = useT()
  const lang = useSettings((s) => s.lang)
  const active = streak.current > 0
  const weekday = (ms: number) => new Date(ms).toLocaleDateString(lang === 'pt' ? 'pt-BR' : 'en', { weekday: 'narrow' })

  return (
    <section
      className="card flex flex-col gap-4 p-5"
      style={active ? { borderColor: 'var(--color-orange)', boxShadow: '0 3px 0 var(--color-orange)' } : undefined}
      aria-label={t('Streak')}
    >
      <div className="flex items-center gap-4">
        <div className={`text-7xl leading-none ${active ? '' : 'opacity-40 grayscale'}`} aria-hidden>🔥</div>
        <div className="min-w-0">
          <div className="flex items-baseline gap-2">
            <span className={`text-6xl font-black leading-none ${active ? 'text-orange' : 'text-muted'}`}>{streak.current}</span>
            <span className="text-lg font-extrabold">{streak.current === 1 ? t('day streak') : t('days streak')}</span>
          </div>
          <p className="mt-1 text-sm text-muted">
            {streak.practicedToday
              ? t('You practised today. See you tomorrow!')
              : active
                ? t('Practice today to keep your streak!')
                : t('Practice today to start a streak!')}
          </p>
        </div>
      </div>
      <ol className="flex justify-between" aria-label={t('Last 7 days')}>
        {streak.week.map((d) => (
          <li key={d.key} className="flex flex-col items-center gap-1">
            <span className="text-xs uppercase text-muted">{weekday(d.ms)}</span>
            <span
              className={`flex h-9 w-9 items-center justify-center rounded-full border-2 text-lg font-black ${
                d.done ? 'border-orange bg-orange text-white' : d.today ? 'border-orange text-orange' : 'border-line text-transparent'
              }`}
              aria-label={d.done ? t('Practised') : t('Not practised')}
            >
              {d.done ? '✓' : '·'}
            </span>
          </li>
        ))}
      </ol>
      {streak.longest > streak.current && (
        <p className="text-center text-xs text-muted">{t('Longest streak: {n}', { n: streak.longest })}</p>
      )}
    </section>
  )
}
