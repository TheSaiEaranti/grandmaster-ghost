import { useNavigate } from 'react-router-dom'

const FLOATING_PIECES: Array<{ glyph: string; style: React.CSSProperties; animClass: string; delay: string }> = [
  { glyph: 'G', style: { top: '7%',  left: '5%',   fontSize: '5rem',   opacity: 0.07 }, animClass: 'animate-float',      delay: '0s'    },
  { glyph: '♜', style: { top: '10%', right: '7%',  fontSize: '7.5rem', opacity: 0.055 }, animClass: 'animate-float-slow', delay: '1.4s'  },
  { glyph: '♞', style: { top: '44%', left: '2%',   fontSize: '4.5rem', opacity: 0.08 }, animClass: 'animate-float-med',  delay: '0.7s'  },
  { glyph: '♝', style: { bottom: '20%', left: '9%',  fontSize: '5.5rem', opacity: 0.07 }, animClass: 'animate-float',    delay: '2.1s'  },
  { glyph: '♛', style: { bottom: '7%',  right: '6%', fontSize: '8rem',   opacity: 0.05 }, animClass: 'animate-float-slow', delay: '0.4s' },
  { glyph: '♚', style: { top: '60%',  right: '3%',  fontSize: '5rem',   opacity: 0.06 }, animClass: 'animate-float-med',  delay: '3s'    },
  { glyph: '♙', style: { top: '26%',  left: '16%',  fontSize: '3.5rem', opacity: 0.09 }, animClass: 'animate-float',      delay: '1s'    },
  { glyph: '♖', style: { bottom: '32%', right: '13%', fontSize: '4rem', opacity: 0.07 }, animClass: 'animate-float-med', delay: '2.4s'  },
  { glyph: '♔', style: { top: '72%',  left: '21%',  fontSize: '3rem',   opacity: 0.06 }, animClass: 'animate-float-slow', delay: '1.8s' },
  { glyph: '♗', style: { top: '4%',   left: '40%',  fontSize: '3.5rem', opacity: 0.05 }, animClass: 'animate-float',      delay: '3.5s' },
]

const FEATURES = [
  {
    title: 'Scout Any Player',
    desc: 'Pull 60 real games from Lichess or Chess.com and build a style fingerprint.',
  },
  {
    title: 'Watch Ghosts Battle',
    desc: 'Two AI ghosts play each other in real-time, driven by their unique fingerprints.',
  },
  {
    title: 'Challenge a Ghost',
    desc: 'Play against any ghost, blend two styles together, or train against your own past self.',
  },
]

export function Landing() {
  const navigate = useNavigate()

  return (
    <div className="min-h-screen bg-chess-950 text-white relative overflow-hidden flex flex-col">

      {/* Chess board background pattern */}
      <div className="absolute inset-0 chess-bg opacity-40 pointer-events-none" />

      {/* Central radial glow */}
      <div
        className="absolute pointer-events-none animate-pulse-glow"
        style={{
          top: '50%', left: '50%',
          transform: 'translate(-50%, -50%)',
          width: '700px', height: '700px',
          background: 'radial-gradient(ellipse at center, rgba(34,197,94,0.12) 0%, transparent 70%)',
          borderRadius: '50%',
        }}
      />

      {/* Floating chess pieces */}
      {FLOATING_PIECES.map((p, i) => (
        <div
          key={i}
          className={`absolute pointer-events-none select-none text-chess-accent ${p.animClass}`}
          style={{ ...p.style, animationDelay: p.delay }}
        >
          {p.glyph}
        </div>
      ))}

      {/* ── Navbar ── */}
      <nav className="relative z-10 flex items-center justify-between px-8 py-5">
        <div className="flex items-center gap-2">
          <span className="text-chess-accent text-2xl">G</span>
          <span className="font-bold text-lg tracking-wide text-white">GrandmasterGhost</span>
        </div>
        <div className="flex items-center gap-4">
          <button
            onClick={() => navigate('/scout')}
            className="text-sm text-gray-400 hover:text-chess-glow transition-colors"
          >
            Scout
          </button>
          <button
            onClick={() => navigate('/lobby')}
            className="text-sm px-4 py-1.5 border border-chess-accent/40 hover:border-chess-accent text-chess-glow rounded-lg transition-colors"
          >
            Open App
          </button>
        </div>
      </nav>

      {/* ── Hero ── */}
      <main className="relative z-10 flex-1 flex flex-col items-center justify-center text-center px-4 gap-8 py-12">

        {/* Badge */}
        <div className="anim-init animate-fade-up inline-flex items-center gap-2 px-4 py-1.5 rounded-full border border-chess-accent/30 bg-chess-accent/5 text-chess-muted text-xs tracking-widest uppercase font-medium">
          <span className="w-1.5 h-1.5 rounded-full bg-chess-accent animate-pulse inline-block" />
          AI-Powered Chess Experience
        </div>

        {/* Title */}
        <div className="anim-init animate-fade-up-d1 flex flex-col items-center gap-1 leading-none">
          <h1 className="text-7xl sm:text-8xl md:text-9xl font-black tracking-tighter text-white">
            GRANDMASTER
          </h1>
          <h1 className="text-7xl sm:text-8xl md:text-9xl font-black tracking-tighter text-chess-accent text-glow">
            GHOST
          </h1>
        </div>

        {/* Subtitle */}
        <p className="anim-init animate-fade-up-d2 text-lg sm:text-xl text-gray-400 max-w-xl leading-relaxed">
          Build an AI that thinks, attacks, and blunders exactly like any real chess player.
          Powered by their actual game history.
        </p>

        {/* CTA buttons */}
        <div className="anim-init animate-fade-up-d3 flex flex-wrap gap-4 justify-center">
          <button
            onClick={() => navigate('/lobby')}
            className="group px-9 py-4 bg-chess-accent hover:bg-chess-glow text-black font-bold rounded-xl text-lg
                       transition-all duration-200 hover:scale-105 hover:shadow-2xl hover:shadow-chess-accent/30"
          >
            Enter the Arena
            <span className="ml-2 inline-block transition-transform group-hover:translate-x-1">→</span>
          </button>
          <button
            onClick={() => navigate('/scout')}
            className="px-9 py-4 border border-chess-accent/40 hover:border-chess-accent text-chess-glow
                       font-semibold rounded-xl text-lg transition-all duration-200 hover:bg-chess-accent/8 hover:scale-105"
          >
            Scout a Player
          </button>
        </div>

        {/* Feature cards */}
        <div className="anim-init animate-fade-in-slow w-full max-w-3xl grid grid-cols-1 sm:grid-cols-3 gap-4 mt-4">
          {FEATURES.map((f) => (
            <div
              key={f.title}
              className="bg-chess-900/80 border border-chess-700/60 hover:border-chess-accent/50
                         rounded-xl p-5 text-left transition-all duration-200 glow-border"
            >
              <h3 className="font-bold text-white mb-1.5">{f.title}</h3>
              <p className="text-gray-500 text-sm leading-relaxed">{f.desc}</p>
            </div>
          ))}
        </div>

      </main>

      {/* ── Footer ── */}
      <footer className="relative z-10 text-center py-4 text-gray-700 text-xs">
        Built with Lichess API · Chess.com API · pgvector · Claude AI
      </footer>
    </div>
  )
}
