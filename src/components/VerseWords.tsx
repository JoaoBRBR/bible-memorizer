import type { Segment } from '../lib/db'
import { emojiAt, wordTokens } from '../lib/wordEmoji'

/** A word with its emoji small above it, or just the word. */
export function WordWithEmoji({ word, emoji, small = false }: { word: string; emoji?: string; small?: boolean }) {
  if (!emoji) return <>{word}</>
  return <ruby>{word}<rp>(</rp><rt className={`${small ? 'text-[0.6em]' : 'text-[0.72em]'} leading-none`}>{emoji}</rt><rp>)</rp></ruby>
}

/**
 * A verse's words, each with its emoji (if any) small above it. With `onWord`, every word becomes a
 * button (used when choosing emojis); without it the verse is just text.
 */
export default function VerseWords({ seg, onWord, size = 'normal' }: {
  seg: Pick<Segment, 'text' | 'emojis'>
  onWord?: (index: number, word: string) => void
  size?: 'normal' | 'small'
}) {
  const rt = size === 'small' ? 'text-[0.6em]' : 'text-[0.72em]'
  return (
    <>
      {wordTokens(seg.text).map((tok, k) => {
        const emoji = emojiAt(seg, tok.index)
        const word = emoji
          ? <ruby>{tok.text}<rp>(</rp><rt className={`${rt} leading-none`}>{emoji}</rt><rp>)</rp></ruby>
          : tok.text
        if (onWord && tok.index !== null) {
          const index = tok.index
          return (
            <button
              key={k} type="button" onClick={() => onWord(index, tok.text)}
              className={`mr-1.5 inline-block rounded-lg border-2 px-1.5 text-left ${emoji ? 'border-blue bg-blue-soft' : 'border-line bg-snow'} active:translate-y-0.5`}
            >
              {word}
            </button>
          )
        }
        return <span key={k} className="mr-1.5 inline-block">{word}</span>
      })}
    </>
  )
}
