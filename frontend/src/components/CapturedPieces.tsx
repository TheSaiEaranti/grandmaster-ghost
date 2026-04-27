const PIECE_VALUE: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9 }

const WHITE_SYMBOLS: Record<string, string> = { p: '♙', n: '♘', b: '♗', r: '♖', q: '♕' }
const BLACK_SYMBOLS: Record<string, string> = { p: '♟', n: '♞', b: '♝', r: '♜', q: '♛' }

const STARTING: Record<string, number> = { p: 8, n: 2, b: 2, r: 2, q: 1 }

function parseCounts(fen: string) {
  const position = fen.split(' ')[0]
  const w: Record<string, number> = { p: 0, n: 0, b: 0, r: 0, q: 0 }
  const b: Record<string, number> = { p: 0, n: 0, b: 0, r: 0, q: 0 }
  for (const ch of position) {
    if (ch === ch.toUpperCase() && w[ch.toLowerCase()] !== undefined) w[ch.toLowerCase()]++
    else if (ch === ch.toLowerCase() && b[ch] !== undefined) b[ch]++
  }
  return { w, b }
}

interface CapturedPiecesProps {
  fen: string
  /** 'white' = show pieces captured BY white (black pieces gone) */
  capturedBy: 'white' | 'black'
}

export function CapturedPieces({ fen, capturedBy }: CapturedPiecesProps) {
  const { w, b } = parseCounts(fen)
  const current = capturedBy === 'white' ? b : w
  const symbols = capturedBy === 'white' ? BLACK_SYMBOLS : WHITE_SYMBOLS

  const groups: { symbol: string; count: number; value: number }[] = []
  let materialGain = 0

  for (const type of ['q', 'r', 'b', 'n', 'p'] as const) {
    const missing = STARTING[type] - current[type]
    if (missing > 0) {
      groups.push({ symbol: symbols[type], count: missing, value: PIECE_VALUE[type] })
      materialGain += PIECE_VALUE[type] * missing
    }
  }

  if (groups.length === 0) return null

  return (
    <div className="flex items-center gap-2 flex-wrap">
      <div className="flex items-center gap-1.5 flex-wrap">
        {groups.map(({ symbol, count }) => (
          <span key={symbol} className="flex items-center gap-0.5">
            {Array.from({ length: count }).map((_, i) => (
              <span
                key={i}
                className="text-xl leading-none drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)]"
              >
                {symbol}
              </span>
            ))}
          </span>
        ))}
      </div>
      {materialGain > 0 && (
        <span className="text-xs font-bold px-1.5 py-0.5 rounded bg-ghost-700 text-yellow-300 tabular-nums">
          +{materialGain}
        </span>
      )}
    </div>
  )
}
