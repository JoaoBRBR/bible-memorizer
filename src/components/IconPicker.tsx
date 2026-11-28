import { useState } from 'react'
import EmojiBrowser from './EmojiBrowser'
import { useT } from '../lib/i18n'

export const ICONS = [
  '📖', '🙏', '✝️', '🕊️', '🌱', '🌿', '🌳', '🌾', '🍇', '🍞', '🐑', '🦅',
  '⭐', '👑', '🔥', '💡', '❤️', '🌅', '☀️', '🌙', '🌈', '⛰️', '🌊', '🏠',
  '🛡️', '⚔️', '🗝️', '💎', '📜', '🧭', '⚓', '🔔', '🕯️', '🎵', '🎁', '🤝',
  '🧎', '😊', '🌟', '🪨', '🚪', '🛤️', '🏆', '🌸',
]

/** A round button showing the chunk's emoji; tapping it opens a grid to pick another (or none). */
export default function IconPicker({ value, onChange, size = 'md' }: {
  value?: string
  onChange: (icon: string | undefined) => void
  size?: 'sm' | 'md'
}) {
  const t = useT()
  const [open, setOpen] = useState(false)
  const [browsing, setBrowsing] = useState(false)
  const pick = (icon: string | undefined) => { onChange(icon); setOpen(false) }
  return (
    <div className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-label={t('Choose an icon')}
        aria-expanded={open}
        className={`card flex items-center justify-center bg-surface ${size === 'sm' ? 'h-9 w-9 text-lg' : 'h-11 w-11 text-2xl'}`}
      >
        {value ?? <span className="text-base text-muted">🙂＋</span>}
      </button>
      {open && (
        <>
          <button type="button" aria-label={t('Close')} className="fixed inset-0 z-20 cursor-default" onClick={() => setOpen(false)} />
          <div className="card absolute left-0 top-full z-30 mt-2 w-[19rem] max-w-[85vw] bg-surface p-2">
            <div className="grid grid-cols-6 gap-1">
              {ICONS.map((icon) => (
                <button
                  key={icon}
                  type="button"
                  onClick={() => pick(icon)}
                  className={`rounded-xl py-1.5 text-2xl ${icon === value ? 'bg-blue-soft' : 'hover:bg-snow'}`}
                >
                  {icon}
                </button>
              ))}
            </div>
            <button type="button" onClick={() => { setOpen(false); setBrowsing(true) }} className="mt-2 w-full rounded-xl py-1.5 text-sm font-extrabold text-blue hover:bg-snow">
              🔍 {t('Browse more…')}
            </button>
            {value && (
              <button type="button" onClick={() => pick(undefined)} className="mt-2 w-full rounded-xl py-1.5 text-sm text-red hover:bg-snow">
                {t('Remove icon')}
              </button>
            )}
          </div>
        </>
      )}
      {browsing && <EmojiBrowser onClose={() => setBrowsing(false)} onPick={(e) => { onChange(e); setBrowsing(false) }} />}
    </div>
  )
}
