import asyncio
import random
from uuid import UUID

import chess
from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.agent.commentary import generate_mirror_commentary, stream_commentary
from app.agent.graph import decide_move
from app.agent.nodes import GhostState
from app.core.db import AsyncSessionLocal
from app.models.models import GhostGame, Player, StyleFingerprint

router = APIRouter()

MOVE_DELAY = 1.5


@router.websocket("/game/{game_id}")
async def game_ws(websocket: WebSocket, game_id: str) -> None:
    await websocket.accept()
    async with AsyncSessionLocal() as db:
        try:
            commentary_flag = [True]
            await _run_game(websocket, db, game_id, commentary_flag)
        except WebSocketDisconnect:
            pass
        except Exception as exc:
            try:
                await websocket.send_json({"type": "error", "message": str(exc)})
            except Exception:
                pass


async def _run_game(
    websocket: WebSocket, db: AsyncSession, game_id: str, commentary_flag: list
) -> None:
    try:
        gid = UUID(game_id)
    except ValueError:
        await websocket.send_json({"type": "error", "message": "Invalid game ID"})
        return

    result = await db.execute(select(GhostGame).where(GhostGame.id == gid))
    game = result.scalar_one_or_none()
    if not game:
        await websocket.send_json({"type": "error", "message": "Game not found"})
        return

    if game.is_ghost_vs_ghost:
        await _ghost_vs_ghost(websocket, db, game, commentary_flag)
    else:
        await _human_vs_ghost(websocket, db, game, commentary_flag)


# ── Ghost vs Ghost ─────────────────────────────────────────────────────────────

async def _ghost_vs_ghost(
    websocket: WebSocket, db: AsyncSession, game: GhostGame, commentary_flag: list
) -> None:
    meta = game.meta or {}
    era_start = meta.get("era_start")
    era_end = meta.get("era_end")

    white_blend = meta.get("white_blend")  # {player_b_id, ratio}
    black_blend = meta.get("black_blend")

    if white_blend:
        white = await _load_blended_player(
            db, game.white_player_id, UUID(white_blend["player_b_id"]), white_blend["ratio"]
        )
    else:
        white = await _load_player(db, game.white_player_id)

    if black_blend:
        black = await _load_blended_player(
            db, game.black_player_id, UUID(black_blend["player_b_id"]), black_blend["ratio"]
        )
    else:
        black = await _load_player(db, game.black_player_id)

    await websocket.send_json({"type": "game_info", "white": white["name"], "black": black["name"]})

    listener = asyncio.create_task(_settings_listener(websocket, commentary_flag))

    board = chess.Board()
    ply = 0
    tilt: dict[str, float] = {"white": 0.0, "black": 0.0}
    last_eval_abs: list[int | None] = [None]

    try:
        while not board.is_game_over() and ply < 200:
            side = "white" if board.turn == chess.WHITE else "black"
            player = white if side == "white" else black
            state = _build_state(board, player, side, tilt[side], era_start, era_end)

            eval_before = last_eval_abs[0]
            move, san, reasoning, eval_cp = await _pick_ghost_move(board, state, side)
            board.push(move)
            ply += 1

            _update_tilt(tilt, side, eval_before, eval_cp)
            last_eval_abs[0] = eval_cp

            await websocket.send_json({
                "type": "move", "uci": move.uci(), "san": san,
                "fen": board.fen(), "eval_cp": eval_cp, "reasoning": reasoning, "ply": ply,
                "tilt_white": round(tilt["white"], 2),
                "tilt_black": round(tilt["black"], 2),
            })

            if commentary_flag[0]:
                try:
                    async for chunk in stream_commentary(
                        player_name=player["name"], color=side,
                        move=san, fen=state["fen"], reasoning=reasoning,
                    ):
                        await websocket.send_json({"type": "commentary_chunk", "text": chunk})
                except Exception:
                    pass
                await websocket.send_json({"type": "commentary_done", "ply": ply, "move": san})

            await asyncio.sleep(MOVE_DELAY)
    finally:
        listener.cancel()

    await websocket.send_json({
        "type": "game_over",
        "result": board.result() if board.is_game_over() else "*",
    })


async def _settings_listener(websocket: WebSocket, commentary_flag: list) -> None:
    try:
        while True:
            data = await websocket.receive_json()
            if data.get("type") == "set_commentary":
                commentary_flag[0] = bool(data.get("enabled", True))
    except Exception:
        pass


# ── Human vs Ghost ─────────────────────────────────────────────────────────────

async def _human_vs_ghost(
    websocket: WebSocket, db: AsyncSession, game: GhostGame, commentary_flag: list
) -> None:
    human_is_white = game.white_player_id is None
    human_chess_color = chess.WHITE if human_is_white else chess.BLACK

    ghost_id = game.black_player_id if human_is_white else game.white_player_id
    ghost_side = "black" if human_is_white else "white"

    meta = game.meta or {}
    era_start = meta.get("era_start")
    era_end = meta.get("era_end")
    mirror_coach = meta.get("mirror_coach", False)

    blend = meta.get("blend")
    if blend:
        ghost = await _load_blended_player(
            db, ghost_id, UUID(blend["player_b_id"]), blend["ratio"]
        )
    else:
        ghost = await _load_player(db, ghost_id)

    await websocket.send_json({
        "type": "game_info",
        "white": "You" if human_is_white else ghost["name"],
        "black": ghost["name"] if human_is_white else "You",
        "human_color": "white" if human_is_white else "black",
        "mirror_coach": mirror_coach,
    })

    board = chess.Board()
    ply = 0
    tilt: dict[str, float] = {"white": 0.0, "black": 0.0}
    last_eval_abs: list[int | None] = [None]

    while not board.is_game_over() and ply < 200:
        is_human_turn = board.turn == human_chess_color

        if is_human_turn:
            await websocket.send_json({"type": "your_turn", "fen": board.fen()})

            move = None
            while move is None:
                try:
                    data = await websocket.receive_json()
                except Exception:
                    return

                if data.get("type") == "set_commentary":
                    commentary_flag[0] = bool(data.get("enabled", True))

                elif data.get("type") == "request_takeback":
                    if ply >= 2:
                        board.pop()
                        board.pop()
                        ply -= 2
                        await websocket.send_json({
                            "type": "takeback_accepted",
                            "fen": board.fen(),
                            "ply": ply,
                        })
                    else:
                        await websocket.send_json({
                            "type": "error", "message": "Nothing to take back"
                        })
                    move = None
                    break

                elif data.get("type") == "human_move":
                    uci = data.get("uci", "")
                    try:
                        candidate = chess.Move.from_uci(uci)
                        if candidate in board.legal_moves:
                            move = candidate
                    except Exception:
                        pass
                    if move is None:
                        await websocket.send_json({
                            "type": "illegal_move", "message": "Illegal move, try again"
                        })

            if move is None:
                continue

            fen_before = board.fen()
            san = board.san(move)
            board.push(move)
            ply += 1
            await websocket.send_json({
                "type": "move", "uci": move.uci(), "san": san,
                "fen": board.fen(), "eval_cp": None, "reasoning": "", "ply": ply,
                "tilt_white": round(tilt["white"], 2),
                "tilt_black": round(tilt["black"], 2),
            })

            if mirror_coach:
                asyncio.create_task(
                    _run_mirror_coach(
                        websocket, ghost, fen_before,
                        move.uci(), san, era_start, era_end,
                    )
                )

        else:
            state = _build_state(board, ghost, ghost_side, tilt[ghost_side], era_start, era_end)
            eval_before = last_eval_abs[0]
            move, san, reasoning, eval_cp = await _pick_ghost_move(board, state, ghost_side)
            board.push(move)
            ply += 1

            _update_tilt(tilt, ghost_side, eval_before, eval_cp)
            last_eval_abs[0] = eval_cp

            await websocket.send_json({
                "type": "move", "uci": move.uci(), "san": san,
                "fen": board.fen(), "eval_cp": eval_cp, "reasoning": reasoning, "ply": ply,
                "tilt_white": round(tilt["white"], 2),
                "tilt_black": round(tilt["black"], 2),
            })
            await asyncio.sleep(MOVE_DELAY)

    await websocket.send_json({
        "type": "game_over",
        "result": board.result() if board.is_game_over() else "*",
    })


async def _run_mirror_coach(
    websocket: WebSocket,
    ghost: dict,
    fen_before: str,
    human_uci: str,
    human_san: str,
    era_start: int | None,
    era_end: int | None,
) -> None:
    try:
        board_snapshot = chess.Board(fen_before)
        side = "white" if board_snapshot.turn == chess.WHITE else "black"
        state = _build_state(board_snapshot, ghost, side, 0.0, era_start, era_end)

        result_state = await asyncio.wait_for(decide_move(state), timeout=20.0)
        ghost_uci = result_state.get("chosen_move", "")
        ghost_reasoning = result_state.get("reasoning", "")

        ghost_san = ""
        if ghost_uci:
            try:
                ghost_san = chess.Board(fen_before).san(chess.Move.from_uci(ghost_uci))
            except Exception:
                ghost_san = ghost_uci

        text = await generate_mirror_commentary(
            player_name=ghost["name"],
            human_move=human_san,
            ghost_move=ghost_san or "?",
            same=(human_uci == ghost_uci),
            reasoning=ghost_reasoning,
        )
        await websocket.send_json({"type": "mirror_commentary", "text": text})
    except Exception:
        pass


# ── Helpers ────────────────────────────────────────────────────────────────────

def _build_state(
    board: chess.Board,
    player: dict,
    side: str,
    tilt_meter: float = 0.0,
    era_start: int | None = None,
    era_end: int | None = None,
) -> GhostState:
    return GhostState(
        fen=board.fen(), player_name=player["name"],
        player_db_id=player.get("db_id"),
        platform=player["platform"],
        rating=player["rating"], style_summary=player["style_summary"],
        style_vector=player["style_vector"], move_number=board.fullmove_number,
        side_to_move=side, tilt_meter=tilt_meter,
        era_start=era_start, era_end=era_end,
        candidates=[], retrieved_positions=[],
        chosen_move="", confidence=0.0, reasoning="",
    )


def _update_tilt(tilt: dict, side: str, eval_before: int | None, eval_after: int | None) -> None:
    if eval_before is None or eval_after is None:
        tilt[side] = max(0.0, tilt[side] * 0.92)
        return
    # eval_cp is always from White's absolute perspective
    change = eval_after - eval_before
    side_change = change if side == "white" else -change  # positive = side improved
    if side_change < -150:
        tilt[side] = min(1.0, tilt[side] + 0.35)
    elif side_change < -80:
        tilt[side] = min(1.0, tilt[side] + 0.15)
    else:
        tilt[side] = max(0.0, tilt[side] * 0.85)


async def _pick_ghost_move(
    board: chess.Board, state: GhostState, side: str
) -> tuple[chess.Move, str, str, int | None]:
    try:
        result_state = await asyncio.wait_for(decide_move(state), timeout=30.0)
        uci = result_state.get("chosen_move", "")
        if uci:
            move = chess.Move.from_uci(uci)
            if move in board.legal_moves:
                raw_cp = (
                    result_state["candidates"][0].get("score_cp")
                    if result_state.get("candidates") else None
                )
                eval_cp = raw_cp if side == "white" else (-raw_cp if raw_cp is not None else None)
                return move, board.san(move), result_state.get("reasoning", ""), eval_cp
    except Exception:
        pass
    move = random.choice(list(board.legal_moves))
    return move, board.san(move), "", None


async def _load_player(db: AsyncSession, player_id) -> dict:
    if player_id is None:
        return _default_player("Ghost")
    result = await db.execute(select(Player).where(Player.id == player_id))
    player = result.scalar_one_or_none()
    if not player:
        return _default_player("Ghost")
    fp_result = await db.execute(
        select(StyleFingerprint).where(StyleFingerprint.player_id == player.id)
    )
    fp = fp_result.scalar_one_or_none()
    features = (fp.features or {}) if fp else {}
    return {
        "name": player.username,
        "db_id": str(player.id),
        "platform": player.platform or "lichess",
        "rating": player.rating or 1500,
        "style_summary": _features_to_summary(features, player.username),
        "style_vector": (list(fp.vector) if fp.vector is not None else []) if fp else [],
        "_features": features,
    }


async def _load_blended_player(
    db: AsyncSession, player_id_a, player_id_b, ratio: float
) -> dict:
    """ratio=0.0 → 100% player A; ratio=1.0 → 100% player B."""
    a = await _load_player(db, player_id_a)
    b = await _load_player(db, player_id_b)

    vec_a = a.get("style_vector") or []
    vec_b = b.get("style_vector") or []
    if len(vec_a) > 0 and len(vec_b) > 0 and len(vec_a) == len(vec_b):
        blended_vec = [(1 - ratio) * va + ratio * vb for va, vb in zip(vec_a, vec_b)]
    else:
        blended_vec = vec_a if len(vec_a) > 0 else vec_b

    feat_a: dict = a.get("_features", {})
    feat_b: dict = b.get("_features", {})
    all_keys = set(feat_a) | set(feat_b)
    blended_features: dict = {
        k: (1 - ratio) * feat_a.get(k, 0.5) + ratio * feat_b.get(k, 0.5)
        for k in all_keys
    }

    pct_a = int((1 - ratio) * 100)
    pct_b = 100 - pct_a
    name = f"{pct_a}% {a['name']} / {pct_b}% {b['name']}"

    return {
        "name": name,
        "db_id": a.get("db_id"),  # retrieval biased toward primary player
        "platform": a["platform"],
        "rating": int((1 - ratio) * a["rating"] + ratio * b["rating"]),
        "style_summary": (
            f"A blend of {a['name']} ({pct_a}%) and {b['name']} ({pct_b}%). "
            + _features_to_summary(blended_features, name)
        ),
        "style_vector": blended_vec,
        "_features": blended_features,
    }


def _default_player(name: str) -> dict:
    return {
        "name": name, "db_id": None, "platform": "lichess", "rating": 1500,
        "style_summary": f"{name} is a balanced chess player.",
        "style_vector": [], "_features": {},
    }


def _features_to_summary(features: dict, name: str) -> str:
    traits = []
    if features.get("aggression", 0.5) > 0.65:
        traits.append("aggressive attacker who favors sharp tactical play")
    elif features.get("aggression", 0.5) < 0.35:
        traits.append("positional, solid player who avoids complications")
    if features.get("blunder_rate", 0.3) > 0.5:
        traits.append("prone to blunders under pressure")
    if features.get("endgame_accuracy", 0.5) > 0.7:
        traits.append("excellent endgame technique")
    if features.get("opening_diversity", 0.5) > 0.65:
        traits.append("wide and unpredictable opening repertoire")
    if features.get("complexity", 0.5) > 0.65:
        traits.append("prefers complex, unbalanced positions")
    summary = ", ".join(traits) if traits else "balanced, all-around style"
    return f"{name} has a {summary}."
