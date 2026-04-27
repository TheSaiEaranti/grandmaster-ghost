import { useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { Board } from '../components/Board'
import { CapturedPieces } from '../components/CapturedPieces'
import { CommentaryFeed } from '../components/CommentaryFeed'
import { EvalBar } from '../components/EvalBar'
import { MoveList } from '../components/MoveList'
import { useGame } from '../hooks/useGame'

function TiltMeter({ tilt, label }: { tilt: number; label: string }) {
  if (tilt < 0.1) return null
  const flames = tilt > 0.65 ? 3 : tilt > 0.3 ? 2 : 1
  const color = tilt > 0.65 ? 'text-red-400' : tilt > 0.3 ? 'text-orange-400' : 'text-yellow-500'
  return (
    <span
      className={`text-xs ${color}`}
      title={`${label} is ${tilt > 0.65 ? 'tilted' : 'rattled'} (${Math.round(tilt * 100)}%)`}
    >
      {'🔥'.repeat(flames)}
    </span>
  )
}

export function Watch() {
  const { gameId } = useParams<{ gameId: string }>()
  const navigate = useNavigate()
  const [showCommentary, setShowCommentary] = useState(true)

  const {
    fen, moves, evalCp, commentary, streamingCommentary,
    whiteName, blackName, gameOver, result, connected, error,
    tiltWhite, tiltBlack,
    setCommentaryEnabled,
  } = useGame(gameId ?? '')

  function toggleCommentary() {
    const next = !showCommentary
    setShowCommentary(next)
    setCommentaryEnabled(next)
  }

  function copyPGN() {
    const pgn = moves
      .map((m, i) => (i % 2 === 0 ? `${Math.floor(i / 2) + 1}. ${m.san}` : m.san))
      .join(' ')
    navigator.clipboard.writeText(pgn).catch(() => {})
  }

  return (
    <div className="h-screen bg-chess-950 text-white flex flex-col p-6 gap-4 overflow-hidden">
      {/* Header */}
      <div className="flex items-center gap-3 max-w-7xl w-full mx-auto shrink-0">
        <button onClick={() => navigate('/lobby')} className="text-gray-500 hover:text-chess-glow text-sm transition-colors">
          ← Lobby
        </button>
        <h2 className="font-semibold text-gray-300">Ghost vs Ghost</h2>
        <div className="ml-auto flex items-center gap-2">
          {moves.length > 2 && (
            <button
              onClick={copyPGN}
              className="text-xs px-3 py-1 rounded-full border border-chess-700/60 text-gray-400 hover:border-chess-accent hover:text-chess-glow transition-colors"
            >
              Copy PGN
            </button>
          )}
          <button
            onClick={toggleCommentary}
            className={`text-xs px-3 py-1 rounded-full border transition-colors ${
              showCommentary
                ? 'border-chess-accent text-chess-glow'
                : 'border-chess-700/60 text-gray-500 hover:border-chess-600'
            }`}
          >
            {showCommentary ? 'Commentary on' : 'Commentary off'}
          </button>
          {gameOver ? (
            <span className="text-yellow-400 font-semibold text-sm">
              {result === '1-0' ? `${whiteName || 'White'} wins`
                : result === '0-1' ? `${blackName || 'Black'} wins`
                : 'Draw'}
            </span>
          ) : (
            <div className="flex items-center gap-2 text-sm">
              <span className={`w-2 h-2 rounded-full ${connected ? 'bg-green-400 animate-pulse' : 'bg-red-500'}`} />
              <span className="text-gray-400">{connected ? 'Live' : 'Connecting…'}</span>
            </div>
          )}
        </div>
      </div>

      {error && (
        <div className="max-w-7xl w-full mx-auto bg-red-900/40 border border-red-700 rounded px-4 py-2 text-sm text-red-300 shrink-0">
          {error}
        </div>
      )}

      {/* Main layout */}
      <div className="flex gap-6 flex-1 min-h-0 max-w-7xl w-full mx-auto">

        {/* Board column */}
        <div className="flex flex-col gap-2 shrink-0">
          {/* Black player + captures */}
          <div className="flex flex-col gap-1 px-1 min-h-[2.5rem]">
            <span className="text-sm text-gray-300 font-medium flex items-center gap-2">
              ⬛ {blackName || '…'}
              <TiltMeter tilt={tiltBlack} label={blackName || 'Black'} />
            </span>
            <CapturedPieces fen={fen} capturedBy="black" />
          </div>

          {/* Board + eval bar */}
          <div className="flex gap-2">
            <div className="h-[512px] w-7">
              <EvalBar evalCp={evalCp} />
            </div>
            <div className="w-[512px]">
              <Board fen={fen} />
            </div>
          </div>

          {/* White player + captures */}
          <div className="flex flex-col gap-1 px-1 min-h-[2.5rem]">
            <CapturedPieces fen={fen} capturedBy="white" />
            <span className="text-sm text-gray-300 font-medium flex items-center gap-2">
              ⬜ {whiteName || '…'}
              <TiltMeter tilt={tiltWhite} label={whiteName || 'White'} />
            </span>
          </div>
        </div>

        {/* Side panel */}
        <div className="flex flex-col gap-4 flex-1 min-h-0">
          <div className="bg-chess-900/70 border border-chess-700/40 rounded-xl p-3 h-48 shrink-0 overflow-hidden">
            <h3 className="text-xs uppercase text-gray-600 mb-2 tracking-widest">Moves</h3>
            <MoveList moves={moves} currentPly={moves.length - 1} onSelectPly={() => {}} />
          </div>
          {showCommentary && (
            <div className="bg-chess-900/70 border border-chess-700/40 rounded-xl p-3 flex-1 min-h-0 overflow-hidden flex flex-col">
              <h3 className="text-xs uppercase text-gray-600 mb-2 tracking-widest shrink-0">Live Commentary</h3>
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
