import type { Streak } from '../lib/streak'
import { useT } from '../lib/i18n'
import { useSettings } from '../store'

/** The streak, big and obvious: flame + number of days, the last 7 days, and a nudge. */
export default function StreakCard({ streak, todayCount, goal }: { streak: Streak; todayCount: number; goal: number }) {
  const t = useT()
  const lang = useSettings((s) => s.lang)
  const active = streak.current > 0
  const progress = goal > 0 ? Math.min(1, todayCount / goal) : 0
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
        {streak.week.map((d) => {
          // Orange tick: you practised. Gold star: you also reached the daily goal. Today also shows how far the goal is.
          const circle = d.goal ? 'border-gold bg-gold text-white' : d.done ? 'border-orange bg-orange text-white' : d.today ? 'border-orange bg-surface text-orange' : 'border-line bg-surface text-transparent'
          const label = d.goal ? t('Daily goal reached') : d.done ? t('Practised') : t('Not practised')
          return (
            <li key={d.key} className="flex flex-col items-center gap-1">
              <span className="text-xs uppercase text-muted">{weekday(d.ms)}</span>
              <span
                className="rounded-full p-[3px]"
                style={d.today ? { background: `conic-gradient(${d.goal ? 'var(--color-gold)' : 'var(--color-green)'} ${Math.round((d.goal ? 1 : progress) * 360)}deg, var(--color-line) 0)` } : undefined}
              >
                <span className={`flex h-9 w-9 items-center justify-center rounded-full border-2 text-lg font-black ${circle}`} aria-label={label} title={label}>
                  {d.goal ? '★' : d.done ? '✓' : '·'}
                </span>
              </span>
            </li>
          )
        })}
      </ol>
      <div className="flex flex-col items-center gap-0.5 text-center text-sm">
        <p className="font-extrabold">🎯 {t('Goal today: {a}/{b}', { a: Math.min(todayCount, goal), b: goal })}</p>
        {streak.goalStreak.current > 0 && (
          <p className="font-extrabold text-orange">★ {t(streak.goalStreak.current === 1 ? '{n} day in a row meeting your goal' : '{n} days in a row meeting your goal', { n: streak.goalStreak.current })}</p>
        )}
        {streak.goalStreak.longest > streak.goalStreak.current && <p className="text-xs text-muted">{t('Longest goal streak: {n}', { n: streak.goalStreak.longest })}</p>}
      </div>
      {streak.longest > streak.current && (
        <p className="text-center text-xs text-muted">{t('Longest streak: {n}', { n: streak.longest })}</p>
      )}
    </section>
  )
}
