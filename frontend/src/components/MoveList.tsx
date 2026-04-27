interface Move {
  uci: string
  san: string
  reasoning?: string
}

interface MoveListProps {
  moves: Move[]
  currentPly: number
  onSelectPly: (ply: number) => void
}

export function MoveList({ moves, currentPly, onSelectPly }: MoveListProps) {
  const pairs: [Move | undefined, Move | undefined][] = []
  for (let i = 0; i < moves.length; i += 2) {
    pairs.push([moves[i], moves[i + 1]])
  }

  return (
    <div className="font-mono text-sm overflow-y-auto h-full">
      {pairs.map(([white, black], idx) => (
        <div key={idx} className="flex gap-2 px-2 py-0.5 hover:bg-ghost-700">
          <span className="text-gray-500 w-6 shrink-0">{idx + 1}.</span>
          <button
            className={`w-14 text-left ${currentPly === idx * 2 ? 'text-purple-400 font-bold' : 'text-gray-200'}`}
            onClick={() => onSelectPly(idx * 2)}
            title={white?.reasoning}
          >
            {white?.san ?? ''}
          </button>
          {black && (
            <button
              className={`w-14 text-left ${currentPly === idx * 2 + 1 ? 'text-purple-400 font-bold' : 'text-gray-200'}`}
              onClick={() => onSelectPly(idx * 2 + 1)}
              title={black.reasoning}
            >
              {black.san}
            </button>
          )}
        </div>
      ))}
    </div>
  )
}
