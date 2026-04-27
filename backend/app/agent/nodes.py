"""
LangGraph node functions for the ghost agent decision pipeline.

Flow per move:
  stockfish_node → retrieval_node → claude_node → sanity_node
"""

import json
import re
from typing import TypedDict

import anthropic
import chess

from app.agent.prompts import GHOST_MOVE_SYSTEM, GHOST_MOVE_USER
from app.core.config import settings


class GhostState(TypedDict):
    fen: str
    player_name: str
    player_db_id: str | None  # UUID string — used by retrieval_node for pgvector lookup
    platform: str
    rating: int
    style_summary: str
    style_vector: list[float]
    move_number: int
    side_to_move: str
    tilt_meter: float       # 0.0 = calm, 1.0 = fully tilted
    era_start: int | None   # e.g. 2014
    era_end: int | None     # e.g. 2018

    # populated by stockfish_node
    candidates: list[dict]  # [{move, score_cp, score_mate}]

    # populated by retrieval_node
    retrieved_positions: list[dict]  # [{fen, move_played, eval_loss, phase, similarity}]

    # populated by claude_node
    chosen_move: str
    confidence: float
    reasoning: str


def _get_position_context(fen: str) -> str:
    board = chess.Board(fen)

    wq = len(board.pieces(chess.QUEEN, chess.WHITE))
    wr = len(board.pieces(chess.ROOK, chess.WHITE))
    wb = len(board.pieces(chess.BISHOP, chess.WHITE))
    wn = len(board.pieces(chess.KNIGHT, chess.WHITE))
    wp = len(board.pieces(chess.PAWN, chess.WHITE))
    white_mat = wq * 9 + wr * 5 + (wb + wn) * 3 + wp

    bq = len(board.pieces(chess.QUEEN, chess.BLACK))
    br = len(board.pieces(chess.ROOK, chess.BLACK))
    bb = len(board.pieces(chess.BISHOP, chess.BLACK))
    bn = len(board.pieces(chess.KNIGHT, chess.BLACK))
    bp = len(board.pieces(chess.PAWN, chess.BLACK))
    black_mat = bq * 9 + br * 5 + (bb + bn) * 3 + bp

    if board.fullmove_number <= 10:
        phase = "opening"
    elif (wq + bq) == 0 or (wr + br + wb + bb + wn + bn) <= 2:
        phase = "endgame"
    else:
        phase = "middlegame"

    parts = [f"Phase: {phase}", f"Material: White={white_mat} Black={black_mat}"]
    if white_mat != black_mat:
        diff = white_mat - black_mat
        parts.append(f"{'White' if diff > 0 else 'Black'} is up {abs(diff)} material points")
    if board.is_check():
        parts.append("SIDE TO MOVE IS IN CHECK")

    captures = sum(1 for m in board.legal_moves if board.is_capture(m))
    if captures:
        parts.append(f"{captures} capture(s) available")

    return ". ".join(parts) + "."


def _get_tilt_context(name: str, tilt: float) -> str:
    if tilt > 0.65:
        return (
            f"\nPSYCHOLOGICAL STATE: {name} just blundered badly and is TILTED — frustrated and "
            "playing emotionally. They are overreaching, trying to win back the initiative quickly. "
            "Choose an aggressive or risky move, even if objectively suboptimal."
        )
    if tilt > 0.3:
        return (
            f"\nPSYCHOLOGICAL STATE: {name} is rattled after a difficult sequence. "
            "They may overpress or play impatiently."
        )
    return ""


def _get_era_context(era_start: int | None, era_end: int | None) -> str:
    if era_start and era_end:
        return f"\nERA: Simulate this player's style specifically from {era_start}–{era_end}."
    if era_start:
        return f"\nERA: Simulate this player's style from {era_start} onwards."
    return ""


async def stockfish_node(state: GhostState) -> GhostState:
    from app.services.stockfish import analyse_position

    analysis = await analyse_position(state["fen"])
    state["candidates"] = [
        {"move": m.move, "score_cp": m.score_cp, "score_mate": m.score_mate}
        for m in analysis.top_moves
    ]
    return state


async def retrieval_node(state: GhostState) -> GhostState:
    player_db_id = state.get("player_db_id")
    if not player_db_id:
        state["retrieved_positions"] = []
        return state

    try:
        from uuid import UUID
        from app.core.db import AsyncSessionLocal
        from app.fingerprint.position_encoder import encode_position
        from sqlalchemy import text

        embedding = encode_position(state["fen"])
        # Safe string interpolation — all values are floats from numpy
        vec_literal = "[" + ",".join(f"{v:.8f}" for v in embedding) + "]"

        era_clause = ""
        if state.get("era_start"):
            era_clause += f" AND EXTRACT(year FROM g.played_at) >= {int(state['era_start'])}"
        if state.get("era_end"):
            era_clause += f" AND EXTRACT(year FROM g.played_at) <= {int(state['era_end'])}"

        sql = text(f"""
            SELECT p.fen, p.move_played, p.eval_loss, p.phase,
                   ROUND((1 - (p.embedding <=> '{vec_literal}'::vector))::numeric, 3) AS similarity
            FROM positions p
            JOIN games g ON p.game_id = g.id
            WHERE g.player_id = :pid
              AND p.move_played IS NOT NULL
              AND p.embedding IS NOT NULL
              {era_clause}
            ORDER BY p.embedding <=> '{vec_literal}'::vector
            LIMIT 8
        """)

        async with AsyncSessionLocal() as db:
            rows = (await db.execute(sql, {"pid": UUID(player_db_id)})).fetchall()

        state["retrieved_positions"] = [
            {
                "fen": r.fen,
                "move_played": r.move_played,
                "eval_loss": r.eval_loss,
                "phase": r.phase,
                "similarity": float(r.similarity),
            }
            for r in rows
        ]
    except Exception as exc:
        print(f"[retrieval_node] {exc}")
        state["retrieved_positions"] = []

    return state


async def claude_node(state: GhostState) -> GhostState:
    client = anthropic.AsyncAnthropic(api_key=settings.anthropic_api_key)

    candidates_text = "\n".join(
        f"  {i + 1}. {c['move']}  "
        + (f"eval: {c['score_cp']:+d} cp" if c.get("score_cp") is not None else f"mate in {c.get('score_mate')}")
        for i, c in enumerate(state["candidates"])
    )
    retrieved_text = (
        "\n".join(
            f"  similarity={p.get('similarity', '?')}  phase={p.get('phase','?')}  "
            f"played: {p['move_played']}  eval_loss: {p.get('eval_loss') or '?'} cp"
            for p in state["retrieved_positions"]
        )
        or "  (none retrieved yet — style is being learned)"
    )

    system = GHOST_MOVE_SYSTEM.format(
        player_name=state["player_name"],
        rating=state["rating"],
        platform=state["platform"],
        style_summary=state["style_summary"],
        tilt_context=_get_tilt_context(state["player_name"], state.get("tilt_meter", 0.0)),
        era_context=_get_era_context(state.get("era_start"), state.get("era_end")),
    )
    user = GHOST_MOVE_USER.format(
        fen=state["fen"],
        move_number=state["move_number"],
        side_to_move=state["side_to_move"],
        position_context=_get_position_context(state["fen"]),
        n=len(state["candidates"]),
        candidates=candidates_text,
        player_name=state["player_name"],
        k=len(state["retrieved_positions"]),
        retrieved_positions=retrieved_text,
    )

    resp = await client.messages.create(
        model="claude-sonnet-4-5",
        max_tokens=256,
        system=system,
        messages=[{"role": "user", "content": user}],
    )

    raw = resp.content[0].text.strip()

    # Robust JSON extraction — handles extra prose around the JSON
    data = None
    json_match = re.search(r'\{[^{}]*"move"[^{}]*\}', raw, re.DOTALL)
    if json_match:
        try:
            data = json.loads(json_match.group())
        except json.JSONDecodeError:
            pass

    if data is None:
        try:
            data = json.loads(raw)
        except json.JSONDecodeError:
            pass

    if data and data.get("move"):
        state["chosen_move"] = data["move"]
        state["confidence"] = float(data.get("confidence", 0.5))
        state["reasoning"] = data.get("reasoning", "")
    else:
        state["chosen_move"] = state["candidates"][0]["move"] if state["candidates"] else ""
        state["confidence"] = 0.0
        state["reasoning"] = "fallback to engine best"

    return state


def sanity_node(state: GhostState) -> GhostState:
    valid_moves = {c["move"] for c in state["candidates"]}
    if state.get("chosen_move") not in valid_moves and valid_moves:
        state["chosen_move"] = state["candidates"][0]["move"]
        state["confidence"] = 0.0
        state["reasoning"] = "sanity fallback to engine best"
    return state
