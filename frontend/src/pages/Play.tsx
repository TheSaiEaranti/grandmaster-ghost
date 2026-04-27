import { useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { Board } from '../components/Board'
import { CommentaryFeed } from '../components/CommentaryFeed'
import { EvalBar } from '../components/EvalBar'
import { MoveList } from '../components/MoveList'
import { useGame } from '../hooks/useGame'

export function Play() {
  const { gameId } = useParams<{ gameId: string }>()
  const navigate = useNavigate()
  const [showCommentary, setShowCommentary] = useState(true)
  const { fen, moves, evalCp, commentary, streamingCommentary, connected, error } = useGame(gameId ?? '')

  return (
    <div className="h-screen bg-ghost-900 text-white flex flex-col p-6 gap-4 overflow-hidden">
      <div className="flex items-center gap-4 max-w-5xl w-full mx-auto shrink-0">
        <button onClick={() => navigate('/')} className="text-gray-400 hover:text-white text-sm transition-colors">
          ← Back
        </button>
        <h2 className="font-semibold text-gray-300">vs Ghost</h2>
        <div className="ml-auto flex items-center gap-3">
          <button
            onClick={() => setShowCommentary((v) => !v)}
            className={`text-xs px-3 py-1 rounded-full border transition-colors ${
              showCommentary
                ? 'border-purple-500 text-purple-400'
                : 'border-gray-600 text-gray-500 hover:border-gray-400'
            }`}
          >
            {showCommentary ? 'Commentary on' : 'Commentary off'}
          </button>
          <div className="flex items-center gap-2 text-sm">
            <span className={`w-2 h-2 rounded-full ${connected ? 'bg-green-400 animate-pulse' : 'bg-red-500'}`} />
            <span className="text-gray-400">{connected ? 'Connected' : 'Connecting…'}</span>
          </div>
        </div>
      </div>

      {error && (
        <div className="max-w-5xl w-full mx-auto bg-red-900/40 border border-red-700 rounded px-4 py-2 text-sm text-red-300 shrink-0">
          {error}
        </div>
      )}

      <div className="flex gap-6 flex-1 min-h-0 max-w-5xl w-full mx-auto">
        <div className="flex flex-col gap-1 shrink-0">
          <div className="flex gap-2">
            <div className="h-96 w-4">
              <EvalBar evalCp={evalCp} />
            </div>
            <div className="w-96">
              <Board fen={fen} />
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-4 flex-1 min-h-0">
          <div className="bg-ghost-800 rounded-lg p-3 h-48 shrink-0 overflow-hidden">
            <h3 className="text-xs uppercase text-gray-500 mb-2 tracking-wide">Moves</h3>
            <MoveList moves={moves} currentPly={moves.length - 1} onSelectPly={() => {}} />
          </div>
          {showCommentary && (
            <div className="bg-ghost-800 rounded-lg p-3 flex-1 min-h-0 overflow-hidden flex flex-col">
              <h3 className="text-xs uppercase text-gray-500 mb-2 tracking-wide shrink-0">Commentary</h3>
              <div className="flex-1 min-h-0 overflow-y-auto">
                <CommentaryFeed entries={commentary} streaming={streamingCommentary} />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
