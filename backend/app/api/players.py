from uuid import UUID

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import get_db
from app.models.models import Player, StyleFingerprint
from app.services.pipeline import run_pipeline

router = APIRouter()


class PlayerCreate(BaseModel):
    platform: str
    username: str


@router.get("")
async def list_players(db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Player).order_by(Player.created_at.desc()))
    players = result.scalars().all()
    return [
        {
            "id": str(p.id),
            "username": p.username,
            "platform": p.platform,
            "rating": p.rating,
            "display_name": p.display_name,
        }
        for p in players
    ]


@router.post("")
async def create_player(
    body: PlayerCreate,
    background_tasks: BackgroundTasks,
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(Player).where(
            (Player.username == body.username) & (Player.platform == body.platform)
        )
    )
    existing = result.scalar_one_or_none()
    if existing:
        # Re-run pipeline to refresh data if already scouted
        background_tasks.add_task(
            run_pipeline, str(existing.id), body.platform, body.username
        )
        return {
            "id": str(existing.id),
            "username": existing.username,
            "platform": existing.platform,
        }

    player = Player(platform=body.platform, username=body.username)
    db.add(player)
    try:
        await db.commit()
    except IntegrityError:
        await db.rollback()
        result2 = await db.execute(
            select(Player).where(
                (Player.username == body.username) & (Player.platform == body.platform)
            )
        )
        player = result2.scalar_one_or_none()
        if not player:
            raise HTTPException(status_code=500, detail="Could not create or find player")
        background_tasks.add_task(run_pipeline, str(player.id), body.platform, body.username)
        return {"id": str(player.id), "username": player.username, "platform": player.platform}

    await db.refresh(player)

    # Kick off full ingestion pipeline in the background
    background_tasks.add_task(
        run_pipeline, str(player.id), body.platform, body.username
    )

    return {
        "id": str(player.id),
        "username": player.username,
        "platform": player.platform,
    }


@router.get("/{player_id}")
async def get_player(player_id: str, db: AsyncSession = Depends(get_db)):
    try:
        pid = UUID(player_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid player ID")

    result = await db.execute(select(Player).where(Player.id == pid))
    player = result.scalar_one_or_none()
    if not player:
        raise HTTPException(status_code=404, detail="Player not found")

    fp_result = await db.execute(
        select(StyleFingerprint).where(StyleFingerprint.player_id == pid)
    )
    fp = fp_result.scalar_one_or_none()

    return {
        "id": str(player.id),
        "username": player.username,
        "platform": player.platform,
        "rating": player.rating,
        "display_name": player.display_name,
        "features": fp.features if fp else None,
    }
