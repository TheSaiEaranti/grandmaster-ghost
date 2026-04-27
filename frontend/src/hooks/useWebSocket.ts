import { useCallback, useEffect, useRef, useState } from 'react'

type WsMessage = Record<string, unknown>

interface UseWebSocketReturn {
  send: (msg: WsMessage) => void
  lastMessage: WsMessage | null
  connected: boolean
}

export function useWebSocket(url: string): UseWebSocketReturn {
  const ws = useRef<WebSocket | null>(null)
  const [connected, setConnected] = useState(false)
  const [lastMessage, setLastMessage] = useState<WsMessage | null>(null)

  useEffect(() => {
    if (!url) return

    ws.current = new WebSocket(url)

    ws.current.onopen = () => setConnected(true)
    ws.current.onclose = () => setConnected(false)
    ws.current.onmessage = (e) => {
      try {
        setLastMessage(JSON.parse(e.data as string))
      } catch {
        // non-JSON frames
      }
    }

    return () => {
      ws.current?.close()
      ws.current = null
    }
  }, [url])

  const send = useCallback((msg: WsMessage) => {
    if (ws.current?.readyState === WebSocket.OPEN) {
      ws.current.send(JSON.stringify(msg))
    }
  }, [])

  return { send, lastMessage, connected }
}
