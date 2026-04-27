from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.api import games, ghosts, players, ws
from app.core.db import Base, engine, get_db

# import models so Base.metadata knows about all tables
import app.models.models  # noqa: F401

app = FastAPI(title="GrandmasterGhost API", version="0.1.0", redirect_slashes=False)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(players.router, prefix="/api/players", tags=["players"])
app.include_router(ghosts.router, prefix="/api/ghosts", tags=["ghosts"])
app.include_router(games.router, prefix="/api/games", tags=["games"])
app.include_router(ws.router, prefix="/ws", tags=["ws"])


@app.on_event("startup")
async def on_startup() -> None:
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
        # HNSW index for sub-millisecond pgvector cosine search on position embeddings
        await conn.execute(text(
            "CREATE INDEX IF NOT EXISTS positions_embedding_hnsw "
            "ON positions USING hnsw (embedding vector_cosine_ops) "
            "WITH (m = 16, ef_construction = 64)"
        ))
        # Add meta column if this is an existing DB without it
        await conn.execute(text(
            "ALTER TABLE ghost_games ADD COLUMN IF NOT EXISTS meta JSONB"
        ))
        # Fix unique constraint: was username-only, must be (username, platform)
        await conn.execute(text("DROP INDEX IF EXISTS ix_players_username"))
        await conn.execute(text(
            "CREATE UNIQUE INDEX IF NOT EXISTS uq_players_username_platform "
            "ON players (username, platform)"
        ))


@app.get("/health")
async def health(db: AsyncSession = Depends(get_db)) -> dict:
    try:
        await db.execute(text("SELECT 1"))
        db_status = "ok"
    except Exception as exc:
        db_status = f"error: {exc}"
    return {"status": "ok", "db": db_status}
