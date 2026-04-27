import { useEffect, useRef } from 'react'

export interface CommentaryEntry {
  ply: number
  move: string
  text: string
}

interface CommentaryFeedProps {
  entries: CommentaryEntry[]
  streaming?: string
}

export function CommentaryFeed({ entries, streaming }: CommentaryFeedProps) {
  const topRef = useRef<HTMLDivElement>(null)

  // Scroll to top whenever a new entry is committed
  useEffect(() => {
    topRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [entries.length])

  const reversed = [...entries].reverse()

  return (
    <div className="flex flex-col gap-2 overflow-y-auto h-full px-3 py-2 text-sm text-gray-300">
      <div ref={topRef} />

      {/* Streaming entry always appears at the top */}
      {streaming && (
        <p className="text-gray-400 italic">
          {streaming}
          <span className="animate-pulse">▌</span>
        </p>
      )}

      {reversed.map((e) => (
        <p key={e.ply}>
          <span className="text-purple-400 font-semibold mr-1">{e.move}</span>
          {e.text}
        </p>
      ))}
    </div>
  )
}
