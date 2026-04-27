# GrandmasterGhost

Play against an AI that thinks, attacks, and blunders exactly like any real chess player — built from their actual game history.

## What it does

**Scout** — Enter any Lichess or Chess.com username. The app fetches 60 of their recent games, extracts a style fingerprint (aggression, opening diversity, time pressure, etc.), and stores position embeddings for RAG retrieval.

**Watch** — Pick two scouted players and watch their AI ghosts play a full game against each other in real-time, with live commentary.

**Play** — Challenge any ghost directly. You can also blend two players' styles (Franken-Ghost), simulate a specific era of their career, or train against a ghost of yourself.

## Stack

| Layer | Tech |
|---|---|
| Frontend | React + TypeScript + Vite + Tailwind |
| Backend | FastAPI + Python |
| AI | Claude (Anthropic API) + LangGraph |
| Chess engine | Stockfish |
| Database | PostgreSQL + pgvector (HNSW index) |
| Realtime | WebSockets |
| Infra | Docker Compose |

## Running locally

### Prerequisites
- Docker + Docker Compose
- An [Anthropic API key](https://console.anthropic.com)

### Setup

```bash
git clone https://github.com/TheSaiEaranti/grandmaster-ghost
cd grandmaster-ghost

cp .env.example .env
# Add your ANTHROPIC_API_KEY to .env

docker compose up -d
```

- Frontend: http://localhost:5173
- Backend API: http://localhost:8000

## How the ghost works

1. **Scout** — pipeline fetches games via Lichess/Chess.com API, samples 6 middlegame positions per game, encodes each as a 256-dim vector, and stores them in pgvector.
2. **Fingerprint** — 8 style dimensions (aggression, blunder rate, opening diversity, endgame accuracy, time pressure, complexity, exchange rate, eval loss) are computed and stored.
3. **Move decision** — for each position: Stockfish generates top candidates → pgvector retrieves the 8 most similar historical positions → Claude picks the most stylistically authentic move.
4. **Tilt system** — large eval swings increase a tilt meter, which pushes Claude toward riskier, more emotional play.
