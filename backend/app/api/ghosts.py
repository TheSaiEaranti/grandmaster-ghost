from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import get_db
from app.models.models import GhostGame, Player

router = APIRouter()


class GhostGameCreate(BaseModel):
    white_player_id: str
    black_player_id: str
    # Franken blending (per side)
    white_blend_id: str | None = None
    white_blend_ratio: float = Field(default=0.5, ge=0.0, le=1.0)
    black_blend_id: str | None = None
    black_blend_ratio: float = Field(default=0.5, ge=0.0, le=1.0)
    # Era
    era_start: int | None = None
    era_end: int | None = None


class HumanGameCreate(BaseModel):
    ghost_player_id: str
    human_color: str  # "white" | "black"
    # Franken blending
    blend_player_id: str | None = None
    blend_ratio: float = Field(default=0.5, ge=0.0, le=1.0)
    # Era
    era_start: int | None = None
    era_end: int | None = None
    # Mirror Coach (Train vs Yourself mode)
    mirror_coach: bool = False


async def _assert_player(db: AsyncSession, pid: UUID) -> None:
    r = await db.execute(select(Player).where(Player.id == pid))
    if not r.scalar_one_or_none():
        raise HTTPException(status_code=404, detail=f"Player {pid} not found")


@router.post("/game")
async def create_ghost_game(body: GhostGameCreate, db: AsyncSession = Depends(get_db)):
    try:
        white_id = UUID(body.white_player_id)
        black_id = UUID(body.black_player_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid player ID")

    await _assert_player(db, white_id)
    await _assert_player(db, black_id)

    meta: dict = {}
    if body.white_blend_id:
        try:
            await _assert_player(db, UUID(body.white_blend_id))
            meta["white_blend"] = {"player_b_id": body.white_blend_id, "ratio": body.white_blend_ratio}
        except ValueError:
            raise HTTPException(status_code=400, detail="Invalid white_blend_id")
    if body.black_blend_id:
        try:
            await _assert_player(db, UUID(body.black_blend_id))
            meta["black_blend"] = {"player_b_id": body.black_blend_id, "ratio": body.black_blend_ratio}
        except ValueError:
            raise HTTPException(status_code=400, detail="Invalid black_blend_id")
    if body.era_start:
        meta["era_start"] = body.era_start
    if body.era_end:
        meta["era_end"] = body.era_end

    game = GhostGame(
        white_player_id=white_id,
        black_player_id=black_id,
        is_ghost_vs_ghost=True,
        moves=[],
        meta=meta or None,
    )
    db.add(game)
    await db.commit()
    await db.refresh(game)
    return {"game_id": str(game.id)}


@router.post("/human-game")
async def create_human_game(body: HumanGameCreate, db: AsyncSession = Depends(get_db)):
    try:
        ghost_id = UUID(body.ghost_player_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid player ID")

    await _assert_player(db, ghost_id)

    meta: dict = {}
    if body.blend_player_id:
        try:
            await _assert_player(db, UUID(body.blend_player_id))
            meta["blend"] = {"player_b_id": body.blend_player_id, "ratio": body.blend_ratio}
        except ValueError:
            raise HTTPException(status_code=400, detail="Invalid blend_player_id")
    if body.era_start:
        meta["era_start"] = body.era_start
    if body.era_end:
        meta["era_end"] = body.era_end
    if body.mirror_coach:
        meta["mirror_coach"] = True

    if body.human_color == "white":
        game = GhostGame(
            white_player_id=None, black_player_id=ghost_id,
            is_ghost_vs_ghost=False, moves=[], meta=meta or None,
        )
    else:
        game = GhostGame(
            white_player_id=ghost_id, black_player_id=None,
            is_ghost_vs_ghost=False, moves=[], meta=meta or None,
        )

    db.add(game)
    await db.commit()
    await db.refresh(game)
    return {"game_id": str(game.id), "human_color": body.human_color}


@router.post("/move")
async def ghost_move():
    return {"status": "not implemented"}
