import asyncio
from dataclasses import dataclass

import chess
import chess.engine

from app.core.config import settings

ANALYSIS_DEPTH = 15
TOP_MOVES = 5


@dataclass
class MoveAnalysis:
    move: str          # UCI
    score_cp: int | None
    score_mate: int | None
    depth: int


@dataclass
class PositionAnalysis:
    fen: str
    top_moves: list[MoveAnalysis]
    best_eval_cp: int | None


async def analyse_position(fen: str) -> PositionAnalysis:
    transport, engine = await chess.engine.popen_uci(settings.stockfish_path)
    board = chess.Board(fen)
    try:
        info = await engine.analyse(
            board,
            chess.engine.Limit(depth=ANALYSIS_DEPTH),
            multipv=TOP_MOVES,
        )
    finally:
        await engine.quit()

    top_moves: list[MoveAnalysis] = []
    for pv in (info if isinstance(info, list) else [info]):
        move = pv["pv"][0].uci() if pv.get("pv") else None
        score = pv.get("score")
        cp = score.relative.score() if score and not score.relative.is_mate() else None
        mate = score.relative.mate() if score and score.relative.is_mate() else None
        if move:
            top_moves.append(MoveAnalysis(move=move, score_cp=cp, score_mate=mate, depth=pv.get("depth", 0)))

    best_eval = top_moves[0].score_cp if top_moves else None
    return PositionAnalysis(fen=fen, top_moves=top_moves, best_eval_cp=best_eval)
