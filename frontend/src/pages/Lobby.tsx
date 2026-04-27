import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Board } from '../components/Board'

interface SavedGhost {
  id: string
  username: string
  platform: string
  createdAt: number
}

type Mode = 'watch' | 'play' | 'franken' | 'train'

export function Lobby() {
  const navigate = useNavigate()
  const [savedGhosts, setSavedGhosts] = useState<SavedGhost[]>([])
  const [selected, setSelected] = useState<string[]>([])
  const [creating, setCreating] = useState(false)
  const [createError, setCreateError] = useState<string | null>(null)
  const [stalePurged, setStalePurged] = useState(false)
  const [mode, setMode] = useState<Mode>('watch')
  const [humanColor, setHumanColor] = useState<'white' | 'black'>('white')

  const [eraEnabled, setEraEnabled] = useState(false)
  const [eraStart, setEraStart] = useState('')
  const [eraEnd, setEraEnd] = useState('')

  const [frankenRatio, setFrankenRatio] = useState(50)

  useEffect(() => {
    const raw = localStorage.getItem('savedGhosts')
    if (!raw) return
    let parsed: SavedGhost[] = []
    try { parsed = JSON.parse(raw) } catch { return }

    fetch('/api/players')
      .then((r) => r.json())
      .then((players: { id: string }[]) => {
        const validIds = new Set(players.map((p) => p.id))
        const valid = parsed.filter((g) => validIds.has(g.id))
        setSavedGhosts(valid)
        if (valid.length !== parsed.length) {
          localStorage.setItem('savedGhosts', JSON.stringify(valid))
          setStalePurged(true)
        }
      })
      .catch(() => setSavedGhosts(parsed))
  }, [])

  const maxSelect = mode === 'watch' ? 2 : mode === 'franken' ? 2 : 1

  function toggleSelect(id: string) {
    setSelected((prev) =>
      prev.includes(id)
        ? prev.filter((x) => x !== id)
        : prev.length < maxSelect
          ? [...prev, id]
          : prev.length === 1
            ? [id]
            : [prev[prev.length - 1], id],
    )
  }

  function removeGhost(id: string) {
    const updated = savedGhosts.filter((g) => g.id !== id)
    setSavedGhosts(updated)
    localStorage.setItem('savedGhosts', JSON.stringify(updated))
    setSelected((prev) => prev.filter((x) => x !== id))
  }

  function switchMode(next: Mode) {
    setMode(next)
    setSelected([])
    setCreateError(null)
    setEraEnabled(false)
    setEraStart('')
    setEraEnd('')
  }

  async function startGame() {
    setCreating(true)
    setCreateError(null)
    try {
      if (mode === 'watch') {
        if (selected.length !== 2) return
        const body: Record<string, unknown> = {
          white_player_id: selected[0],
          black_player_id: selected[1],
        }
        if (eraEnabled && eraStart) body.era_start = parseInt(eraStart)
        if (eraEnabled && eraEnd) body.era_end = parseInt(eraEnd)
        const resp = await fetch('/api/ghosts/game', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        })
        if (!resp.ok) {
          if (resp.status === 404) throw new Error('A selected ghost no longer exists. Please re-scout.')
          throw new Error(`Server error ${resp.status}`)
        }
        navigate(`/watch/${(await resp.json()).game_id}`)

      } else if (mode === 'play') {
        if (selected.length !== 1) return
        const body: Record<string, unknown> = {
          ghost_player_id: selected[0], human_color: humanColor,
        }
        if (eraEnabled && eraStart) body.era_start = parseInt(eraStart)
        if (eraEnabled && eraEnd) body.era_end = parseInt(eraEnd)
        const resp = await fetch('/api/ghosts/human-game', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        })
        if (!resp.ok) {
          if (resp.status === 404) throw new Error('This ghost no longer exists. Please re-scout.')
          throw new Error(`Server error ${resp.status}`)
        }
        const data = await resp.json()
        navigate(`/play-vs-ghost/${data.game_id}`)

      } else if (mode === 'franken') {
        if (selected.length !== 2) return
        const resp = await fetch('/api/ghosts/human-game', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ghost_player_id: selected[0],
            blend_player_id: selected[1],
            blend_ratio: frankenRatio / 100,
            human_color: humanColor,
          }),
        })
        if (!resp.ok) throw new Error(`Server error ${resp.status}`)
        navigate(`/play-vs-ghost/${(await resp.json()).game_id}`)

      } else if (mode === 'train') {
        if (selected.length !== 1) return
        const resp = await fetch('/api/ghosts/human-game', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ghost_player_id: selected[0], human_color: humanColor, mirror_coach: true,
          }),
        })
        if (!resp.ok) throw new Error(`Server error ${resp.status}`)
        navigate(`/play-vs-ghost/${(await resp.json()).game_id}`)
      }
    } catch (err: unknown) {
      setCreateError(err instanceof Error ? err.message : 'Could not start game.')
    }
    setCreating(false)
  }

  const canStart = mode === 'watch' || mode === 'franken' ? selected.length === 2 : selected.length === 1

  const selectionHint = (() => {
    if (mode === 'watch') {
      if (selected.length === 0) return 'Select 2 ghosts — first = White'
      if (selected.length === 1) return '1 of 2 — pick one more'
      return 'Ready to watch'
    }
    if (mode === 'franken') {
      if (selected.length === 0) return 'Select Ghost A'
      if (selected.length === 1) return 'Now select Ghost B'
      return 'Adjust blend below'
    }
    if (mode === 'train') return selected.length === 0 ? 'Select your ghost (scout yourself first)' : 'Ready'
    return selected.length === 0 ? 'Select a ghost to challenge' : 'Ready'
  })()

  const frankenGhostA = savedGhosts.find((g) => g.id === selected[0])
  const frankenGhostB = savedGhosts.find((g) => g.id === selected[1])

  const modeConfig: { key: Mode; label: string; desc: string }[] = [
    { key: 'watch',   label: 'Watch',   desc: 'Ghost vs Ghost'   },
    { key: 'play',    label: 'Play',    desc: 'vs Ghost'         },
    { key: 'franken', label: 'Franken', desc: 'Blend two ghosts' },
    { key: 'train',   label: 'Train',   desc: 'vs Yourself'      },
  ]

  return (
    <div className="min-h-screen bg-chess-950 text-white relative overflow-hidden">
      <div className="absolute inset-0 chess-bg opacity-25 pointer-events-none" />

      {/* ── Header ── */}
      <header className="relative z-10 flex items-center justify-between px-6 py-4 border-b border-chess-700/40">
        <button onClick={() => navigate('/')} className="flex items-center gap-2 group">
          <span className="text-chess-accent text-xl">G</span>
          <span className="font-bold text-sm tracking-wide text-white group-hover:text-chess-glow transition-colors">
            GrandmasterGhost
          </span>
        </button>
        <button
          onClick={() => navigate('/scout')}
          className="px-4 py-2 bg-chess-accent hover:bg-chess-glow text-black text-sm font-bold rounded-lg transition-all hover:scale-105"
        >
          + Scout Player
        </button>
      </header>

      <div className="relative z-10 max-w-5xl mx-auto px-4 py-8 flex flex-col lg:flex-row gap-8">

        {/* ── Left: board preview ── */}
        <div className="hidden lg:flex flex-col items-center gap-4 w-64 shrink-0">
          <div className="w-full rounded-xl overflow-hidden shadow-2xl shadow-chess-accent/10 border border-chess-700/40">
            <Board />
          </div>
          <p className="text-xs text-gray-600 text-center leading-relaxed">
            Each ghost learns from 60+ real games and plays with authentic tendencies, blunders and all.
          </p>
        </div>

        {/* ── Right: controls ── */}
        <div className="flex-1 flex flex-col gap-6">

          {/* Stale notice */}
          {stalePurged && (
            <div className="bg-yellow-900/20 border border-yellow-700/40 rounded-xl px-4 py-3 text-sm text-yellow-300">
              Some saved ghosts were lost after a server restart. Scout them again to rebuild.
            </div>
          )}

          {/* Mode tabs */}
          <div className="grid grid-cols-4 gap-2">
            {modeConfig.map(({ key, label, desc }) => (
              <button
                key={key}
                onClick={() => switchMode(key)}
                className={`rounded-xl p-3 border text-left transition-all duration-150 ${
                  mode === key
                    ? 'border-chess-accent bg-chess-accent/10 shadow-lg shadow-chess-accent/10'
                    : 'border-chess-700/50 hover:border-chess-600 bg-chess-900/60 hover:bg-chess-800/60'
                }`}
              >
                <div className={`font-semibold text-sm ${mode === key ? 'text-chess-glow' : 'text-white'}`}>{label}</div>
                <div className="text-xs text-gray-600 mt-0.5">{desc}</div>
              </button>
            ))}
          </div>

          {/* Mode banner */}
          {mode === 'franken' && (
            <div className="bg-chess-800/40 border border-chess-accent/20 rounded-xl px-4 py-2.5 text-sm text-chess-muted">
              Select 2 ghosts and blend their playing styles with the slider below.
            </div>
          )}
          {mode === 'train' && (
            <div className="bg-chess-800/40 border border-chess-accent/20 rounded-xl px-4 py-2.5 text-sm text-chess-muted">
              Scout yourself first, then select your ghost. Mirror Coach compares your moves to your own tendencies.
            </div>
          )}

          {/* Ghost list */}
          {savedGhosts.length === 0 ? (
            <div className="flex flex-col items-center gap-4 py-16 text-center">
              <p className="text-gray-500">No ghosts yet.</p>
              <button
                onClick={() => navigate('/scout')}
                className="px-6 py-2.5 bg-chess-accent hover:bg-chess-glow text-black font-bold rounded-lg text-sm transition-all hover:scale-105"
              >
                Scout your first player
              </button>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between">
                <h2 className="text-xs uppercase tracking-widest text-gray-500 font-medium">Saved Ghosts</h2>
                <span className="text-xs text-chess-muted">{selectionHint}</span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {savedGhosts.map((g) => {
                  const isSelected = selected.includes(g.id)
                  const selIdx = selected.indexOf(g.id)
                  const badge =
                    mode === 'watch'   ? (selIdx === 0 ? 'White' : 'Black')
                    : mode === 'franken' ? (selIdx === 0 ? 'Ghost A' : 'Ghost B')
                    : 'Selected'

                  return (
                    <div
                      key={g.id}
                      onClick={() => toggleSelect(g.id)}
                      className={`relative rounded-xl p-4 cursor-pointer border transition-all duration-150 ${
                        isSelected
                          ? 'border-chess-accent bg-chess-accent/8 shadow-lg shadow-chess-accent/10'
                          : 'border-chess-700/40 bg-chess-900/70 hover:border-chess-600 hover:bg-chess-800/60'
                      }`}
                    >
                      {isSelected && (
                        <span className="absolute top-2 right-2 text-xs bg-chess-accent text-black font-bold px-1.5 py-0.5 rounded">
                          {badge}
                        </span>
                      )}
                      <p className="font-bold text-white truncate mb-0.5">{g.username}</p>
                      <p className="text-xs text-gray-500 capitalize">{g.platform}</p>
                      <button
                        onClick={(e) => { e.stopPropagation(); removeGhost(g.id) }}
                        className="mt-2 text-xs text-gray-700 hover:text-red-400 transition-colors"
                      >
                        Remove
                      </button>
                    </div>
                  )
                })}
              </div>

              {/* Franken blend slider */}
              {mode === 'franken' && selected.length === 2 && (
                <div className="bg-chess-900/60 border border-chess-700/40 rounded-xl p-4">
                  <div className="flex justify-between text-xs text-gray-400 mb-2">
                    <span className="text-chess-glow font-medium">{frankenGhostA?.username ?? 'Ghost A'}</span>
                    <span className="text-chess-muted font-medium">{frankenGhostB?.username ?? 'Ghost B'}</span>
                  </div>
                  <input
                    type="range" min={0} max={100} value={frankenRatio}
                    onChange={(e) => setFrankenRatio(Number(e.target.value))}
                    className="w-full accent-green-500"
                  />
                  <p className="text-center text-xs text-chess-muted mt-2">
                    {100 - frankenRatio}% {frankenGhostA?.username ?? 'A'} &nbsp;/&nbsp; {frankenRatio}% {frankenGhostB?.username ?? 'B'}
                  </p>
                </div>
              )}

              {/* Era picker */}
              {(mode === 'play' || mode === 'watch') && selected.length > 0 && (
                <div className="bg-chess-900/60 border border-chess-700/40 rounded-xl p-4">
                  <label className="flex items-center gap-2 text-sm text-gray-400 cursor-pointer">
                    <input
                      type="checkbox" checked={eraEnabled}
                      onChange={(e) => setEraEnabled(e.target.checked)}
                      className="accent-green-500"
                    />
                    Simulate a specific era
                  </label>
                  {eraEnabled && (
                    <div className="flex gap-3 mt-3">
                      <div className="flex flex-col gap-1 flex-1">
                        <label className="text-xs text-gray-600">From year</label>
                        <input
                          type="number" placeholder="e.g. 2014" value={eraStart}
                          onChange={(e) => setEraStart(e.target.value)}
                          className="bg-chess-800 border border-chess-700/60 rounded-lg px-3 py-1.5 text-sm text-white focus:border-chess-accent outline-none"
                        />
                      </div>
                      <div className="flex flex-col gap-1 flex-1">
                        <label className="text-xs text-gray-600">To year</label>
                        <input
                          type="number" placeholder="e.g. 2018" value={eraEnd}
                          onChange={(e) => setEraEnd(e.target.value)}
                          className="bg-chess-800 border border-chess-700/60 rounded-lg px-3 py-1.5 text-sm text-white focus:border-chess-accent outline-none"
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Color picker */}
              {(mode === 'play' || mode === 'franken' || mode === 'train') && selected.length >= 1 && (
                <div className="flex items-center gap-3">
                  <span className="text-sm text-gray-500">Play as:</span>
                  {(['white', 'black'] as const).map((c) => (
                    <button
                      key={c}
                      onClick={() => setHumanColor(c)}
                      className={`px-5 py-2 rounded-lg text-sm font-semibold border transition-all ${
                        humanColor === c
                          ? 'border-chess-accent bg-chess-accent/10 text-chess-glow'
                          : 'border-chess-700/50 text-gray-400 hover:border-chess-600'
                      }`}
                    >
                      {c === 'white' ? 'White' : 'Black'}
                    </button>
                  ))}
                </div>
              )}

              {/* Error */}
              {createError && (
                <p className="text-red-400 text-sm bg-red-900/20 border border-red-800/40 rounded-lg px-3 py-2">
                  {createError}
                </p>
              )}

              {/* Start button */}
              {canStart && (
                <button
                  onClick={startGame}
                  disabled={creating}
                  className="w-full py-4 bg-chess-accent hover:bg-chess-glow disabled:opacity-40 text-black font-black
                             rounded-xl text-base transition-all duration-150 hover:scale-[1.02] hover:shadow-lg
                             hover:shadow-chess-accent/25 tracking-wide"
                >
                  {creating ? 'Starting…'
                    : mode === 'watch'   ? 'Watch Ghosts Play'
                    : mode === 'franken' ? 'Play vs Franken-Ghost'
                    : mode === 'train'   ? 'Train vs Yourself'
                    : `Play as ${humanColor === 'white' ? 'White' : 'Black'}`}
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  )
}
