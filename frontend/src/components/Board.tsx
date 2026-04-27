import { useEffect, useRef } from 'react'
import { Chess } from 'chess.js'
import { Chessground } from 'chessground'
import type { Api } from 'chessground/api'
import type { Config } from 'chessground/config'
import 'chessground/assets/chessground.base.css'
import 'chessground/assets/chessground.brown.css'
import 'chessground/assets/chessground.cburnett.css'

interface BoardProps {
  fen?: string
  orientation?: 'white' | 'black'
  interactive?: boolean
  playerColor?: 'white' | 'black'
  onMove?: (uci: string) => void
  config?: Partial<Config>
  className?: string
}

const STARTING_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

function getTurnColor(fen: string): 'white' | 'black' {
  return fen.split(' ')[1] === 'w' ? 'white' : 'black'
}

function getLegalDests(fen: string): Map<string, string[]> {
  const chess = new Chess(fen)
  const dests = new Map<string, string[]>()
  chess.moves({ verbose: true }).forEach((m) => {
    if (!dests.has(m.from)) dests.set(m.from, [])
    dests.get(m.from)!.push(m.to)
  })
  return dests
}

export function Board({
  fen,
  orientation = 'white',
  interactive = false,
  playerColor = 'white',
  onMove,
  config = {},
  className,
}: BoardProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const apiRef = useRef<Api | null>(null)
  const onMoveRef = useRef(onMove)
  onMoveRef.current = onMove

  // Mount chessground once
  useEffect(() => {
    if (!containerRef.current) return
    apiRef.current = Chessground(containerRef.current, {
      fen,
      orientation,
      movable: { free: false },
      animation: { enabled: true, duration: 200 },
      ...config,
    })
    return () => {
      apiRef.current?.destroy()
      apiRef.current = null
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Sync FEN, turn color, and legal moves on every relevant change
  useEffect(() => {
    if (!apiRef.current) return
    const currentFen = fen ?? STARTING_FEN
    const turnColor = getTurnColor(currentFen)

    if (interactive && onMoveRef.current) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const dests = getLegalDests(currentFen) as any
      apiRef.current.set({
        fen: currentFen,
        orientation,
        turnColor,
        movable: {
          free: false,
          color: playerColor,
          dests,
          events: {
            after: (orig: string, dest: string) => {
              const chess = new Chess(currentFen)
              const piece = chess.get(orig as any)
              const isPromotion = piece?.type === 'p' && (dest[1] === '8' || dest[1] === '1')
              onMoveRef.current?.(orig + dest + (isPromotion ? 'q' : ''))
            },
          },
        },
      })
    } else {
      apiRef.current.set({
        fen: currentFen,
        orientation,
        turnColor,
        movable: { free: false, color: undefined, dests: undefined },
      })
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fen, orientation, interactive, playerColor])

  return <div ref={containerRef} className={className ?? 'cg-wrap'} />
}
