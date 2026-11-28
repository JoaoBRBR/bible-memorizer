import type { ReactNode } from 'react'

/**
 * A word block with its emoji directly above it. The emoji takes its own space (it is not laid over the
 * line above), so it clearly belongs to this word, and rows without emojis stay compact.
 */
export default function WordSlot({ emoji, children }: { emoji?: string | false | null; children: ReactNode }) {
  return (
    <span className="mb-3 mr-1.5 inline-flex flex-col items-center align-bottom">
      {emoji ? <span className="-mb-0.5 text-base leading-none" aria-hidden>{emoji}</span> : null}
      {children}
    </span>
  )
}
