import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { FingerprintRadar } from '../components/FingerprintRadar'

export function Scout() {
  const navigate = useNavigate()
  const [platform, setPlatform] = useState<'lichess' | 'chesscom'>('lichess')
  const [username, setUsername] = useState('')
  const [loading, setLoading] = useState(false)
  const [pollingUser, setPollingUser] = useState<string | null>(null)
  const [timedOutPlayerId, setTimedOutPlayerId] = useState<string | null>(null)
  const [checkingNow, setCheckingNow] = useState(false)
  const [features, setFeatures] = useState<Record<string, number> | null>(null)
  const [timedOut, setTimedOut] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function pollForFeatures(playerId: string, timeoutMs: number): Promise<Record<string, number> | null> {
    const POLL_INTERVAL = 3000
    const started = Date.now()
    while (Date.now() - started < timeoutMs) {
      await new Promise((r) => setTimeout(r, POLL_INTERVAL))
      try {
        const pResp = await fetch(`/api/players/${playerId}`)
        if (pResp.ok) {
          const pData = await pResp.json()
          if (pData.features && Object.keys(pData.features).length > 0) return pData.features
        }
      } catch { /* keep polling */ }
    }
    return null
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError(null)
    setFeatures(null)
    setTimedOut(false)
    setTimedOutPlayerId(null)
    setPollingUser(null)

    try {
      const resp = await fetch('/api/players', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ platform, username }),
      })
      if (!resp.ok) throw new Error(`Server error ${resp.status}`)
      const data = await resp.json()

      const raw = localStorage.getItem('savedGhosts') ?? '[]'
      const existing: { id: string; username: string; platform: string; createdAt: number }[] = JSON.parse(raw)
      const entry = { id: data.id, username: data.username ?? username, platform, createdAt: Date.now() }
      localStorage.setItem('savedGhosts', JSON.stringify([
        entry,
        ...existing.filter((g) => !(g.username === username && g.platform === platform)),
      ]))

      setPollingUser(data.username ?? username)
      const realFeatures = await pollForFeatures(data.id, 120_000)
      setPollingUser(null)
      if (realFeatures) {
        setFeatures(realFeatures)
      } else {
        setTimedOut(true)
        setTimedOutPlayerId(data.id)
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to build ghost. Is the backend running?')
    }
    setLoading(false)
  }

  async function handleCheckNow() {
    if (!timedOutPlayerId) return
    setCheckingNow(true)
    const result = await pollForFeatures(timedOutPlayerId, 30_000)
    setCheckingNow(false)
    if (result) { setTimedOut(false); setFeatures(result) }
  }

  return (
    <div className="min-h-screen bg-chess-950 text-white relative overflow-hidden">
      <div className="absolute inset-0 chess-bg opacity-25 pointer-events-none" />

      {/* Header */}
      <header className="relative z-10 flex items-center justify-between px-6 py-4 border-b border-chess-700/40">
        <button onClick={() => navigate('/')} className="flex items-center gap-2 group">
          <span className="text-chess-accent text-xl">+</span>
          <span className="font-bold text-sm tracking-wide text-white group-hover:text-chess-glow transition-colors">
            GrandmasterGhost
          </span>
        </button>
        <button
          onClick={() => navigate('/lobby')}
          className="text-sm text-gray-400 hover:text-chess-glow transition-colors"
        >
          ← Lobby
        </button>
      </header>

      <div className="relative z-10 flex flex-col items-center gap-8 px-4 py-12">
        <div className="text-center">
          <h2 className="text-4xl font-black text-white tracking-tight">Scout a Player</h2>
          <p className="text-gray-500 text-sm mt-2">Build a ghost from their real game history</p>
        </div>

        {/* Search form */}
        <form onSubmit={handleSubmit} className="w-full max-w-md flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <label className="text-xs text-gray-500 uppercase tracking-widest font-medium">Platform</label>
              <select
                value={platform}
                onChange={(e) => setPlatform(e.target.value as 'lichess' | 'chesscom')}
                className="bg-chess-800 border border-chess-700/60 hover:border-chess-600 rounded-lg px-3 py-2.5 text-sm text-white focus:border-chess-accent outline-none transition-colors"
              >
                <option value="lichess">Lichess</option>
                <option value="chesscom">Chess.com</option>
              </select>
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-xs text-gray-500 uppercase tracking-widest font-medium">Username</label>
              <input
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="e.g. DrNykterstein"
                className="bg-chess-800 border border-chess-700/60 rounded-lg px-3 py-2.5 text-sm text-white placeholder-gray-600 focus:border-chess-accent outline-none transition-colors"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={!username || loading}
            className="w-full py-3.5 bg-chess-accent hover:bg-chess-glow disabled:opacity-40 text-black font-black
                       rounded-xl text-base transition-all hover:scale-[1.02] hover:shadow-lg hover:shadow-chess-accent/25"
          >
            {loading ? 'Building Ghost…' : 'Build Ghost'}
          </button>
        </form>

        {/* Error */}
        {error && (
          <div className="bg-red-900/20 border border-red-700/40 rounded-xl px-5 py-3 text-sm text-red-300 max-w-md text-center">
            {error}
          </div>
        )}

        {/* Polling state */}
        {pollingUser && (
          <div className="flex flex-col items-center gap-4 max-w-sm text-center">
            <div className="relative">
              <div className="w-12 h-12 border-2 border-chess-700 rounded-full" />
              <div className="absolute inset-0 w-12 h-12 border-2 border-chess-accent border-t-transparent rounded-full animate-spin" />
              <span className="absolute inset-0 flex items-center justify-center text-lg">+</span>
            </div>
            <div>
              <p className="text-gray-300 text-sm">
                Fetching games from{' '}
                <span className="text-chess-glow font-semibold">
                  {platform === 'chesscom' ? 'Chess.com' : 'Lichess'}
                </span>{' '}
                and building{' '}
                <span className="text-chess-glow font-semibold">{pollingUser}</span>'s fingerprint…
              </p>
              <p className="text-gray-600 text-xs mt-1.5">Takes 30–90 seconds for a fresh scout</p>
            </div>
            <button
              onClick={() => navigate('/lobby')}
              className="text-xs text-gray-600 hover:text-chess-muted underline transition-colors"
            >
              Ghost saved — go to Lobby now
            </button>
          </div>
        )}

        {/* Timed out */}
        {timedOut && (
          <div className="flex flex-col items-center gap-4 max-w-sm text-center bg-chess-900/60 border border-chess-700/40 rounded-xl p-6">
            <p className="text-yellow-400 text-sm">
              Still computing — the ghost is saved and ready to play. Check back in a moment.
            </p>
            <div className="flex gap-3">
              <button
                onClick={handleCheckNow}
                disabled={checkingNow}
                className="px-5 py-2 bg-chess-accent hover:bg-chess-glow disabled:opacity-40 text-black font-bold rounded-lg text-sm transition-all"
              >
                {checkingNow ? 'Checking…' : 'Check now'}
              </button>
              <button
                onClick={() => navigate('/lobby')}
                className="px-5 py-2 bg-chess-800 hover:bg-chess-700 border border-chess-700/60 rounded-lg text-sm font-semibold text-gray-300 transition-all"
              >
                Go to Lobby
              </button>
            </div>
          </div>
        )}

        {/* Fingerprint loaded */}
        {features && (
          <div className="flex flex-col items-center gap-5 w-full max-w-md">
            <div className="bg-chess-900/60 border border-chess-accent/30 rounded-2xl p-4 w-full">
              <FingerprintRadar features={features} label={username} />
            </div>
            <div className="flex flex-col items-center gap-3 text-center">
              <p className="text-chess-glow text-sm font-medium">
                Ghost saved — head to the Lobby to watch or play.
              </p>
              <div className="flex gap-3">
                <button
                  onClick={() => navigate('/lobby')}
                  className="px-6 py-2.5 bg-chess-accent hover:bg-chess-glow text-black font-bold rounded-xl text-sm transition-all hover:scale-105"
                >
                  Go to Lobby →
                </button>
                <button
                  onClick={() => { setFeatures(null); setUsername('') }}
                  className="px-6 py-2.5 border border-chess-700/60 hover:border-chess-600 text-gray-400 rounded-xl text-sm transition-colors"
                >
                  Scout another
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
