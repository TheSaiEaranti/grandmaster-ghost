import { useEffect, useState } from 'react'
import type { CommentaryEntry } from '../components/CommentaryFeed'
import { useWebSocket } from './useWebSocket'

interface GameState {
  fen: string
  moves: { uci: string; san: string; reasoning?: string }[]
  evalCp: number | null
  commentary: CommentaryEntry[]
  streamingCommentary: string
  whiteName: string
  blackName: string
  humanColor: 'white' | 'black' | null
  isYourTurn: boolean
  gameOver: boolean
  result: string | null
  connected: boolean
  error: string | null
  // Tilt meters (0.0 = calm, 1.0 = fully tilted)
  tiltWhite: number
  tiltBlack: number
  // Mirror Coach commentary (Train vs Yourself mode)
  mirrorCommentary: string | null
  mirrorCoachEnabled: boolean
}

const STARTING_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

export function useGame(gameId: string) {
  const wsUrl = gameId
    ? `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws/game/${gameId}`
    : ''

  const { lastMessage, connected, send } = useWebSocket(wsUrl)

  const [state, setState] = useState<Omit<GameState, 'connected'>>({
    fen: STARTING_FEN,
    moves: [],
    evalCp: null,
    commentary: [],
    streamingCommentary: '',
    whiteName: '',
    blackName: '',
    humanColor: null,
    isYourTurn: false,
    gameOver: false,
    result: null,
    error: null,
    tiltWhite: 0,
    tiltBlack: 0,
    mirrorCommentary: null,
    mirrorCoachEnabled: false,
  })

  useEffect(() => {
    if (!lastMessage) return
    const msg = lastMessage as Record<string, unknown>

    if (msg.type === 'game_info') {
      setState((prev) => ({
        ...prev,
        whiteName: (msg.white as string) ?? prev.whiteName,
        blackName: (msg.black as string) ?? prev.blackName,
        humanColor: (msg.human_color as 'white' | 'black') ?? null,
        mirrorCoachEnabled: !!(msg.mirror_coach),
      }))
    }

    if (msg.type === 'your_turn') {
      setState((prev) => ({ ...prev, isYourTurn: true }))
    }

    if (msg.type === 'move') {
      setState((prev) => ({
        ...prev,
        fen: (msg.fen as string) ?? prev.fen,
        moves: [
          ...prev.moves,
          { uci: msg.uci as string, san: msg.san as string, reasoning: msg.reasoning as string },
        ],
        evalCp: msg.eval_cp != null ? (msg.eval_cp as number) : prev.evalCp,
        isYourTurn: false,
        tiltWhite: msg.tilt_white != null ? (msg.tilt_white as number) : prev.tiltWhite,
        tiltBlack: msg.tilt_black != null ? (msg.tilt_black as number) : prev.tiltBlack,
      }))
    }

    if (msg.type === 'takeback_accepted') {
      setState((prev) => {
        const ply = (msg.ply as number) ?? 0
        return {
          ...prev,
          fen: (msg.fen as string) ?? prev.fen,
          moves: prev.moves.slice(0, ply),
          isYourTurn: false,
          tiltWhite: 0,
          tiltBlack: 0,
        }
      })
    }

    if (msg.type === 'commentary_chunk') {
      setState((prev) => ({
        ...prev,
        streamingCommentary: prev.streamingCommentary + (msg.text as string),
      }))
    }

    if (msg.type === 'commentary_done') {
      setState((prev) => ({
        ...prev,
        commentary: [
          ...prev.commentary,
          { ply: msg.ply as number, move: msg.move as string, text: prev.streamingCommentary },
        ],
        streamingCommentary: '',
      }))
    }

    if (msg.type === 'mirror_commentary') {
      setState((prev) => ({ ...prev, mirrorCommentary: msg.text as string }))
    }

    if (msg.type === 'game_over') {
      setState((prev) => ({
        ...prev,
        gameOver: true,
        result: (msg.result as string) ?? '*',
        isYourTurn: false,
      }))
    }

    if (msg.type === 'error') {
      setState((prev) => ({ ...prev, error: (msg.message as string) ?? 'Unknown error' }))
    }
  }, [lastMessage])

  function sendHumanMove(uci: string) {
    send({ type: 'human_move', uci })
  }

  function requestTakeback() {
    send({ type: 'request_takeback' })
  }

  function setCommentaryEnabled(enabled: boolean) {
    send({ type: 'set_commentary', enabled })
  }

  return { ...state, connected, sendHumanMove, requestTakeback, setCommentaryEnabled }
}
