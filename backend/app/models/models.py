from datetime import datetime
from typing import Optional
from uuid import UUID, uuid4

from pgvector.sqlalchemy import Vector
from sqlalchemy import Boolean, DateTime, Float, ForeignKey, Integer, String, Text, UniqueConstraint
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.db import Base


class Player(Base):
    __tablename__ = "players"
    __table_args__ = (UniqueConstraint("username", "platform", name="uq_players_username_platform"),)

    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    platform: Mapped[str] = mapped_column(String(20))  # "lichess" | "chesscom"
    username: Mapped[str] = mapped_column(String(100), index=True)
    display_name: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    rating: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    last_synced_at: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)

    games: Mapped[list["Game"]] = relationship(back_populates="player")
    fingerprint: Mapped[Optional["StyleFingerprint"]] = relationship(
        back_populates="player", uselist=False
    )


class Game(Base):
    __tablename__ = "games"

    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    player_id: Mapped[UUID] = mapped_column(ForeignKey("players.id"), index=True)
    platform_game_id: Mapped[str] = mapped_column(String(100), index=True)
    pgn: Mapped[str] = mapped_column(Text)
    white_username: Mapped[str] = mapped_column(String(100))
    black_username: Mapped[str] = mapped_column(String(100))
    result: Mapped[Optional[str]] = mapped_column(String(10), nullable=True)
    time_control: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)
    opening_name: Mapped[Optional[str]] = mapped_column(String(200), nullable=True)
    opening_eco: Mapped[Optional[str]] = mapped_column(String(10), nullable=True)
    played_at: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)
    analyzed: Mapped[bool] = mapped_column(Boolean, default=False)

    player: Mapped["Player"] = relationship(back_populates="games")
    positions: Mapped[list["Position"]] = relationship(back_populates="game")


class Position(Base):
    __tablename__ = "positions"

    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    game_id: Mapped[UUID] = mapped_column(ForeignKey("games.id"), index=True)
    fen: Mapped[str] = mapped_column(String(100), index=True)
    ply: Mapped[int] = mapped_column(Integer)
    move_played: Mapped[Optional[str]] = mapped_column(String(10), nullable=True)
    stockfish_eval: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    stockfish_top5_moves: Mapped[Optional[dict]] = mapped_column(JSONB, nullable=True)
    eval_loss: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    phase: Mapped[Optional[str]] = mapped_column(String(20), nullable=True)  # opening/middlegame/endgame
    embedding: Mapped[Optional[list]] = mapped_column(Vector(256), nullable=True)

    game: Mapped["Game"] = relationship(back_populates="positions")


class StyleFingerprint(Base):
    __tablename__ = "style_fingerprints"

    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    player_id: Mapped[UUID] = mapped_column(ForeignKey("players.id"), unique=True)
    vector: Mapped[Optional[list]] = mapped_column(Vector(256), nullable=True)
    features: Mapped[Optional[dict]] = mapped_column(JSONB, nullable=True)
    computed_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

    player: Mapped["Player"] = relationship(back_populates="fingerprint")


class GhostGame(Base):
    __tablename__ = "ghost_games"

    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    white_player_id: Mapped[Optional[UUID]] = mapped_column(
        ForeignKey("players.id"), nullable=True
    )
    black_player_id: Mapped[Optional[UUID]] = mapped_column(
        ForeignKey("players.id"), nullable=True
    )
    moves: Mapped[Optional[list]] = mapped_column(JSONB, nullable=True)
    result: Mapped[Optional[str]] = mapped_column(String(10), nullable=True)
    started_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    ended_at: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)
    is_ghost_vs_ghost: Mapped[bool] = mapped_column(Boolean, default=False)
    meta: Mapped[Optional[dict]] = mapped_column(JSONB, nullable=True)

    commentary_logs: Mapped[list["CommentaryLog"]] = relationship(
        back_populates="ghost_game"
    )


class CommentaryLog(Base):
    __tablename__ = "commentary_log"

    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    ghost_game_id: Mapped[UUID] = mapped_column(ForeignKey("ghost_games.id"), index=True)
    ply: Mapped[int] = mapped_column(Integer)
    move: Mapped[str] = mapped_column(String(10))
    commentary: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

    ghost_game: Mapped["GhostGame"] = relationship(back_populates="commentary_logs")
