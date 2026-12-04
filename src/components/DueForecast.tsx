import { dueForecast } from '../lib/forecast'
import { useT } from '../lib/i18n'
import { useSettings } from '../store'

/** The next seven days of reviews, so a pile of due verses never comes as a surprise. */
export default function DueForecast({ dueTimes }: { dueTimes: number[] }) {
  const t = useT()
  const lang = useSettings((s) => s.lang)
  if (dueTimes.length === 0) return null
  const days = dueForecast(dueTimes)
  const max = Math.max(1, ...days.map((d) => d.count))
  const total = days.reduce((n, d) => n + d.count, 0)
  const name = (ms: number) => new Date(ms).toLocaleDateString(lang === 'pt' ? 'pt-BR' : 'en', { weekday: 'narrow' })

  return (
    <section className="card flex flex-col gap-3 p-4" aria-label={t('Reviews coming up')}>
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="font-black">🔔 {t('Reviews coming up')}</h2>
        <span className="text-sm text-muted">
          {days[0].count > 0 ? t(days[0].count === 1 ? '{n} verse today' : '{n} verses today', { n: days[0].count }) : t('Nothing due today')}
          {days[1].count > 0 ? ` · ${t('{n} tomorrow', { n: days[1].count })}` : ''}
        </span>
      </div>
      <ol className="flex h-20 items-end justify-between gap-2" aria-label={t('Verses due each day')}>
        {days.map((d) => (
          <li key={d.key} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
            <span className="text-xs font-black text-muted">{d.count || ''}</span>
            <span
              className={`w-full max-w-9 rounded-t-lg ${d.today ? 'bg-orange' : 'bg-blue'} ${d.count ? '' : 'opacity-20'}`}
              style={{ height: `${d.count ? Math.max(12, (d.count / max) * 100) : 8}%` }}
              title={t(d.count === 1 ? '{n} verse' : '{n} verses', { n: d.count })}
            />
            <span className={`text-xs uppercase ${d.today ? 'font-black text-orange' : 'text-muted'}`}>{d.today ? '•' : name(d.ms)}</span>
          </li>
        ))}
      </ol>
      {total === 0 && <p className="text-center text-sm text-muted">{t('Nothing due this week. Well done!')}</p>}
    </section>
  )
}
