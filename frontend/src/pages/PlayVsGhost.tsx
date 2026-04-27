import { useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { Board } from '../components/Board'
import { CapturedPieces } from '../components/CapturedPieces'
import { EvalBar } from '../components/EvalBar'
import { MoveList } from '../components/MoveList'
import { useGame } from '../hooks/useGame'

function TiltMeter({ tilt, label }: { tilt: number; label: string }) {
  if (tilt < 0.1) return null
  const flames = tilt > 0.65 ? 3 : tilt > 0.3 ? 2 : 1
  const color = tilt > 0.65 ? 'text-red-400' : tilt > 0.3 ? 'text-orange-400' : 'text-yellow-500'
  return (
    <span className={`text-xs font-medium ${color} flex items-center gap-0.5`} title={`${label} tilt: ${Math.round(tilt * 100)}%`}>
      {'🔥'.repeat(flames)}
    </span>
  )
}

export function PlayVsGhost() {
  const { gameId } = useParams<{ gameId: string }>()
  const navigate = useNavigate()
  const [copied, setCopied] = useState(false)

  const {
    fen, moves, evalCp,
    whiteName, blackName, humanColor,
    isYourTurn, gameOver, result, connected, error,
    tiltWhite, tiltBlack, mirrorCommentary, mirrorCoachEnabled,
    sendHumanMove, requestTakeback,
  } = useGame(gameId ?? '')

  const orientation = humanColor === 'black' ? 'black' : 'white'
  const ghostName = humanColor === 'white' ? blackName : whiteName
  const humanIsTop = orientation === 'black'
  const ghostTilt = humanColor === 'white' ? tiltBlack : tiltWhite

  function copyPGN() {
    const pgn = moves
      .map((m, i) => (i % 2 === 0 ? `${Math.floor(i / 2) + 1}. ${m.san}` : m.san))
      .join(' ')
    navigator.clipboard.writeText(pgn).catch(() => {})
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const topLabel = humanIsTop ? '⬜ You' : `⬛ ${ghostName || 'Ghost'}`
  const bottomLabel = humanIsTop ? `⬛ ${ghostName || 'Ghost'}` : '⬜ You'
  const topCapturedBy: 'white' | 'black' = humanIsTop ? 'white' : 'black'
  const bottomCapturedBy: 'white' | 'black' = humanIsTop ? 'black' : 'white'

  return (
    <div className="h-screen bg-chess-950 text-white flex flex-col p-6 gap-4 overflow-hidden">
      {/* Header */}
      <div className="flex items-center gap-3 max-w-7xl w-full mx-auto shrink-0">
        <button onClick={() => navigate('/lobby')} className="text-gray-500 hover:text-chess-glow text-sm transition-colors">
          ← Lobby
        </button>

        <h2 className="font-semibold text-gray-300 flex items-center gap-2">
          You vs {ghostName || 'Ghost'}
          <TiltMeter tilt={ghostTilt} label={ghostName || 'Ghost'} />
        </h2>
        {mirrorCoachEnabled && (
          <span className="text-xs px-2 py-0.5 rounded-full bg-indigo-900/60 border border-indigo-600 text-indigo-300">
            Mirror Coach
          </span>
        )}

        <div className="ml-auto flex items-center gap-2">
          {moves.length > 2 && (
            <button
              onClick={copyPGN}
              className="text-xs px-3 py-1 rounded-full border border-gray-600 text-gray-400 hover:border-gray-400 hover:text-gray-200 transition-colors"
            >
              {copied ? 'Copied!' : 'Copy PGN'}
            </button>
          )}

          {moves.length >= 2 && !gameOver && (
            <button
              onClick={requestTakeback}
              className="text-xs px-3 py-1 rounded-full border border-gray-600 text-gray-400 hover:border-yellow-500 hover:text-yellow-400 transition-colors"
            >
              ↩ Takeback
            </button>
          )}

          {gameOver ? (
            <span className="text-yellow-400 font-semibold text-sm">
              {result === '1-0'
                ? humanColor === 'white' ? 'You win!' : `${ghostName} wins`
                : result === '0-1'
                  ? humanColor === 'black' ? 'You win!' : `${ghostName} wins`
                  : 'Draw'}
            </span>
          ) : isYourTurn ? (
            <span className="text-green-400 font-semibold text-sm animate-pulse">Your turn</span>
          ) : (
            <div className="flex items-center gap-2 text-sm">
              <span className={`w-2 h-2 rounded-full ${connected ? 'bg-chess-accent animate-pulse' : 'bg-red-500'}`} />
              <span className="text-gray-400">
                {connected ? `${ghostName || 'Ghost'} is thinking…` : 'Connecting…'}
              </span>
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
          {/* Top player */}
          <div className="flex flex-col gap-1 px-1 min-h-[2.5rem]">
            <span className="text-sm text-gray-300 font-medium">{topLabel}</span>
            <CapturedPieces fen={fen} capturedBy={topCapturedBy} />
          </div>

          <div className="flex gap-2">
            <div className="h-[512px] w-7">
              <EvalBar evalCp={evalCp} />
            </div>
            <div className="w-[512px]">
              <Board
                fen={fen}
                orientation={orientation}
                interactive={isYourTurn && !gameOver}
                playerColor={humanColor ?? 'white'}
                onMove={sendHumanMove}
              />
            </div>
          </div>

          {/* Bottom player */}
          <div className="flex flex-col gap-1 px-1 min-h-[2.5rem]">
            <CapturedPieces fen={fen} capturedBy={bottomCapturedBy} />
            <span className="text-sm text-gray-300 font-medium">{bottomLabel}</span>
          </div>
        </div>

        {/* Side panel */}
        <div className="flex flex-col gap-4 flex-1 min-h-0">
          <div className="bg-chess-900/70 border border-chess-700/40 rounded-xl p-3 flex-1 min-h-0 overflow-hidden">
            <h3 className="text-xs uppercase text-gray-600 mb-2 tracking-widest">Moves</h3>
            <MoveList moves={moves} currentPly={moves.length - 1} onSelectPly={() => {}} />
          </div>

          {/* Ghost reasoning */}
          {moves.length > 0 && moves[moves.length - 1].reasoning && (
            <div className="bg-chess-900/70 border border-chess-700/40 rounded-xl p-3 shrink-0">
              <h3 className="text-xs uppercase text-gray-600 mb-1 tracking-widest">Ghost reasoning</h3>
              <p className="text-sm text-gray-400 italic leading-snug">
                {moves[moves.length - 1].reasoning}
              </p>
            </div>
          )}

          {/* Mirror Coach */}
          {mirrorCoachEnabled && mirrorCommentary && (
            <div className="bg-indigo-900/30 border border-indigo-700/60 rounded-lg p-3 shrink-0">
              <h3 className="text-xs uppercase text-indigo-400 mb-1 tracking-wide">Mirror Coach</h3>
              <p className="text-sm text-indigo-200 leading-snug">{mirrorCommentary}</p>
            </div>
          )}

          {/* Tilt indicator (larger display when high) */}
          {ghostTilt > 0.3 && (
            <div className={`rounded-lg p-3 shrink-0 border ${
              ghostTilt > 0.65
                ? 'bg-red-900/30 border-red-700/60'
                : 'bg-orange-900/20 border-orange-700/40'
            }`}>
              <p className={`text-xs font-semibold ${ghostTilt > 0.65 ? 'text-red-400' : 'text-orange-400'}`}>
                {ghostTilt > 0.65
                  ? `${ghostName || 'Ghost'} is TILTED — playing erratically`
                  : `${ghostName || 'Ghost'} is rattled — may overpress`}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
