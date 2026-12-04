import { Link } from '../lib/nav'
import BackupSection from './BackupSection'
import MyTextsSection from './MyTextsSection'
import { GOAL_OPTIONS } from '../lib/daily'
import { EMOJI_MODES } from '../lib/emojiCue'
import { playSound } from '../lib/sound'
import { speak, speechSupported } from '../lib/speech'
import { LANGS } from '../lib/lang'
import { useT } from '../lib/i18n'
import type { Theme } from '../lib/theme'
import { useSettings } from '../store'

const THEMES: { id: Theme; icon: string; label: string }[] = [
  { id: 'light', icon: '☀️', label: 'Light' },
  { id: 'dark', icon: '🌙', label: 'Dark' },
  { id: 'system', icon: '🖥️', label: 'Auto' },
]

function Segmented<T extends string>({ value, options, onChange, label }: {
  value: T
  options: { id: T; text: string }[]
  onChange: (v: T) => void
  label: string
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex gap-2">
      {options.map((o) => (
        <button
          key={o.id}
          role="radio"
          aria-checked={o.id === value}
          onClick={() => onChange(o.id)}
          className={`card flex-1 px-2 py-3 text-center ${o.id === value ? 'card-selected text-blue' : ''}`}
        >
          {o.text}
        </button>
      ))}
    </div>
  )
}

/** Small settings panel: interface language and theme. */
export default function SettingsSheet({ onClose }: { onClose: () => void }) {
  const t = useT()
  const { lang, setLang, theme, setTheme, dailyGoal, setDailyGoal, resetTips, emojiMode, setEmojiMode, soundOn, setSoundOn, voiceSpeed, setVoiceSpeed } = useSettings()
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/50 sm:items-center" role="dialog" aria-modal="true" aria-label={t('Settings')}>
      <button className="absolute inset-0 cursor-default" aria-label={t('Close')} onClick={onClose} />
      <div className="card relative flex w-full max-w-md flex-col gap-5 max-h-[90dvh] overflow-y-auto rounded-b-none p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:rounded-b-2xl">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-black">⚙️ {t('Settings')}</h2>
          <button onClick={onClose} className="text-2xl text-muted" aria-label={t('Close')}>✕</button>
        </div>
        <section className="flex flex-col gap-2">
          <h3 className="text-sm uppercase tracking-widest text-muted">{t('Language')}</h3>
          <Segmented label={t('Language')} value={lang} onChange={setLang} options={LANGS.map((l) => ({ id: l.id, text: l.label }))} />
        </section>
        <section className="flex flex-col gap-2">
          <h3 className="text-sm uppercase tracking-widest text-muted">{t('Theme')}</h3>
          <Segmented label={t('Theme')} value={theme} onChange={setTheme} options={THEMES.map((o) => ({ id: o.id, text: `${o.icon} ${t(o.label)}` }))} />
        </section>
        <section className="flex flex-col gap-2">
          <h3 className="text-sm uppercase tracking-widest text-muted">{t('Daily goal')}</h3>
          <Segmented
            label={t('Daily goal')} value={String(dailyGoal)} onChange={(v) => setDailyGoal(Number(v))}
            options={GOAL_OPTIONS.map((n) => ({ id: String(n), text: String(n) }))}
          />
          <p className="text-sm text-muted">{t('Games per day. After that you can still play more if you like.')}</p>
        </section>
        <section className="flex flex-col gap-2">
          <h3 className="text-sm uppercase tracking-widest text-muted">{t('Sound effects')}</h3>
          <Segmented
            label={t('Sound effects')} value={soundOn ? 'on' : 'off'}
            onChange={(v) => { setSoundOn(v === 'on'); if (v === 'on') playSound('correct') }}
            options={[{ id: 'on', text: `🔊 ${t('On')}` }, { id: 'off', text: `🔇 ${t('Off')}` }]}
          />
        </section>
        {speechSupported() && (
          <section className="flex flex-col gap-2">
            <h3 className="text-sm uppercase tracking-widest text-muted">{t('Reading aloud')}</h3>
            <Segmented
              label={t('Voice speed')} value={voiceSpeed}
              onChange={(v) => { setVoiceSpeed(v); speak('settings-sample', [t('The Lord is my shepherd.')], useSettings.getState().lang) }}
              options={[{ id: 'normal', text: t('Normal') }, { id: 'slow', text: t('Slow') }]}
            />
            <p className="text-sm text-muted">{t('The 🔊 buttons read verses aloud with your phone’s own voice.')}</p>
          </section>
        )}
        <section className="flex flex-col gap-2">
          <h3 className="text-sm uppercase tracking-widest text-muted">{t('Emojis in games')}</h3>
          <Segmented
            label={t('Emojis in games')} value={emojiMode} onChange={setEmojiMode}
            options={EMOJI_MODES.map((m) => ({ id: m, text: m === 'cue' ? t('As a cue') : m === 'hint' ? t('Only as a hint') : t('Never') }))}
          />
          <p className="text-sm text-muted">{t('The emojis you put on words. As a cue they show while you learn and hide at the hardest levels until you ask for help.')}</p>
        </section>
        <section className="flex flex-col gap-2">
          <h3 className="text-sm uppercase tracking-widest text-muted">{t('Game tips')}</h3>
          <p className="text-sm text-muted">{t('Each game explains itself the first few times, then hides the tips.')}</p>
          <button className="btn btn-ghost self-start !text-sm" onClick={resetTips}>{t('Show tips again')}</button>
        </section>
        <MyTextsSection />
        <BackupSection />
        <Link to="/about" onClick={onClose} className="self-start text-blue">ℹ️ {t('About and credits')}</Link>
      </div>
    </div>
  )
}
