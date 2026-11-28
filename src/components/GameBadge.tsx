import { useCoachParams } from '../lib/learning'

/** Name of the game, top right, while the coach (or a retry) has picked it for you. Free play doesn't need it. */
export default function GameBadge({ emoji, name }: { emoji: string; name: string }) {
  const { coached, retry } = useCoachParams()
  if (!coached && !retry) return null
  return (
    <span className="ml-auto shrink-0 rounded-xl bg-blue-soft px-2.5 py-1 text-sm font-black text-blue" aria-label={name}>
      {emoji} {name}
    </span>
  )
}
