"""
Player ingestion pipeline: Lichess/Chess.com → positions → embeddings → fingerprint.

Called as a FastAPI BackgroundTask from POST /api/players.
Creates its own DB session so it runs safely after the request returns.
"""

import io
import re
from collections import Counter
from datetime import datetime
from uuid import UUID

import chess
import chess.pgn

from app.core.db import AsyncSessionLocal
from app.fingerprint.extractor import features_to_vector
from app.fingerprint.features import PlayerFeatures
from app.fingerprint.position_encoder import encode_position
from app.models.models import Game, Player, Position, StyleFingerprint

MAX_GAMES = 60          # fetch at most this many games per scout
POSITIONS_PER_GAME = 6  # sample this many middlegame positions per game
SKIP_OPENING_PLY = 10   # ignore the first N half-moves (opening theory)


# ── Public entry point ─────────────────────────────────────────────────────────

async def run_pipeline(player_id: str, platform: str, username: str) -> None:
    """Run the full ingestion pipeline. Safe to call as a background task."""
    async with AsyncSessionLocal() as db:
        try:
            await _pipeline(db, player_id, platform, username)
        except Exception as exc:
            print(f"[pipeline] ERROR {username}: {exc}")


# ── Pipeline steps ─────────────────────────────────────────────────────────────

async def _pipeline(db, player_id: str, platform: str, username: str) -> None:
    pid = UUID(player_id)
    print(f"[pipeline] Starting {platform}/{username}")

    if platform == "chesscom":
        from app.services.chesscom import fetch_recent_games
        raw_games = await fetch_recent_games(username, max_games=MAX_GAMES)
        games_data = [_normalize_chesscom_game(g) for g in raw_games]
    else:
        from app.services.lichess import fetch_games
        games_data = await fetch_games(username, max_games=MAX_GAMES)

    if not games_data:
        print(f"[pipeline] No games found for {username}")
        return

    # Determine which platform_game_ids already exist
    from sqlalchemy import select
    existing_rows = await db.execute(select(Game.platform_game_id).where(Game.player_id == pid))
    existing_ids: set[str] = {r[0] for r in existing_rows}

    new_games: list[Game] = []
    new_positions: list[dict] = []

    for g in games_data:
        gid = g.get("id", "")
        if not gid or gid in existing_ids:
            continue
        game_rec, positions = _process_game(g, pid, username)
        if game_rec:
            new_games.append(game_rec)
            new_positions.extend(positions)

    # Bulk-insert games
    for game_rec in new_games:
        db.add(game_rec)
    await db.flush()  # populate game_rec.id

    # Build lookup: platform_game_id → db id
    game_id_map = {g.platform_game_id: g.id for g in new_games}

    # Bulk-insert positions
    for pos in new_positions:
        gdb_id = game_id_map.get(pos["platform_game_id"])
        if gdb_id is None:
            continue
        db.add(Position(
            game_id=gdb_id,
            fen=pos["fen"],
            ply=pos["ply"],
            move_played=pos["move_played"],
            phase=pos["phase"],
            embedding=pos["embedding"],
        ))

    # Compute + upsert fingerprint
    features = _compute_features(games_data, username)
    vec = features_to_vector(features)
    feat_dict = _features_to_dict(features)

    from sqlalchemy import select as sel
    fp_row = (await db.execute(sel(StyleFingerprint).where(StyleFingerprint.player_id == pid))).scalar_one_or_none()
    if fp_row:
        fp_row.vector = vec
        fp_row.features = feat_dict
        fp_row.computed_at = datetime.utcnow()
    else:
        db.add(StyleFingerprint(player_id=pid, vector=vec, features=feat_dict))

    # Update player rating + sync timestamp
    player = (await db.execute(sel(Player).where(Player.id == pid))).scalar_one_or_none()
    if player:
        rating = _latest_rating(games_data, username)
        if rating:
            player.rating = rating
        player.last_synced_at = datetime.utcnow()

    await db.commit()
    print(f"[pipeline] Done {username}: {len(new_games)} new games, {len(new_positions)} positions")


# ── Chess.com normalizer ───────────────────────────────────────────────────────

def _normalize_chesscom_game(g: dict) -> dict:
    """Map a Chess.com game object to a Lichess-shaped dict reused by the pipeline."""
    url = g.get("url", "")
    game_id = url.rstrip("/").rsplit("/", 1)[-1] if url else ""

    white_result = g.get("white", {}).get("result", "")
    black_result = g.get("black", {}).get("result", "")
    if white_result == "win":
        winner = "white"
    elif black_result == "win":
        winner = "black"
    else:
        winner = None

    pgn_str = g.get("pgn", "")

    eco_match = re.search(r'\[ECO "([^"]+)"\]', pgn_str)
    eco = eco_match.group(1) if eco_match else ""

    # Extract first move (e.g. "e4") from "1. e4 e5 ..." or "1. e4 ..."
    first_move = ""
    m = re.search(r"1\.\s+(\S+)", pgn_str)
    if m:
        first_move = m.group(1)

    tc_str = g.get("time_control", "")
    clock_initial = None
    tc_match = re.match(r"^(\d+)", tc_str)
    if tc_match:
        clock_initial = int(tc_match.group(1))

    return {
        "id": game_id,
        "pgn": pgn_str,
        "players": {
            "white": {
                "user": {"name": g.get("white", {}).get("username", "")},
                "rating": g.get("white", {}).get("rating"),
            },
            "black": {
                "user": {"name": g.get("black", {}).get("username", "")},
                "rating": g.get("black", {}).get("rating"),
            },
        },
        "winner": winner,
        "opening": {"eco": eco},
        "moves": first_move,
        "clock": {"initial": clock_initial} if clock_initial is not None else {},
    }


# ── Game processing ────────────────────────────────────────────────────────────

def _process_game(g: dict, player_id: UUID, username: str) -> tuple[Game | None, list[dict]]:
    pgn_str = g.get("pgn", "")
    game_id = g.get("id", "")
    if not pgn_str or not game_id:
        return None, []

    try:
        pgn = chess.pgn.read_game(io.StringIO(pgn_str))
    except Exception:
        return None, []
    if not pgn:
        return None, []

    headers = pgn.headers
    white_name = headers.get("White", "").lower()
    is_white = username.lower() == white_name

    played_at = None
    for date_key in ("UTCDate", "Date"):
        ds = headers.get(date_key, "")
        if ds and "." in ds:
            try:
                played_at = datetime.strptime(ds, "%Y.%m.%d")
                break
            except ValueError:
                pass

    game_rec = Game(
        player_id=player_id,
        platform_game_id=game_id,
        pgn=pgn_str,
        white_username=headers.get("White", ""),
        black_username=headers.get("Black", ""),
        result=headers.get("Result", "*"),
        time_control=headers.get("TimeControl", ""),
        opening_name=headers.get("Opening", ""),
        opening_eco=headers.get("ECO", ""),
        played_at=played_at,
        analyzed=True,
    )

    positions = _sample_positions(pgn, game_id, is_white)
    return game_rec, positions


def _sample_positions(pgn: chess.pgn.Game, game_id: str, is_white: bool) -> list[dict]:
    moves = list(pgn.mainline_moves())
    total = len(moves)
    if total < SKIP_OPENING_PLY + 4:
        return []

    # Sample evenly from middlegame window, only on the player's turns
    start = SKIP_OPENING_PLY
    end = max(start + 1, total - 2)

    player_plies = [
        ply for ply in range(start, end)
        if (ply % 2 == 0) == is_white  # white moves on even plies (0-indexed)
    ]

    if not player_plies:
        return []

    step = max(1, len(player_plies) // POSITIONS_PER_GAME)
    sampled = player_plies[::step][:POSITIONS_PER_GAME]

    board = pgn.board()
    positions: list[dict] = []

    for ply, move in enumerate(moves):
        if ply in sampled:
            fen = board.fen()
            move_uci = move.uci()

            if ply < 20:
                phase = "opening"
            elif ply > 60 or _is_endgame(board):
                phase = "endgame"
            else:
                phase = "middlegame"

            positions.append({
                "platform_game_id": game_id,
                "fen": fen,
                "ply": ply,
                "move_played": move_uci,
                "phase": phase,
                "embedding": encode_position(fen),
            })
        board.push(move)

    return positions


def _is_endgame(board: chess.Board) -> bool:
    queens = len(board.pieces(chess.QUEEN, chess.WHITE)) + len(board.pieces(chess.QUEEN, chess.BLACK))
    minors = sum(
        len(board.pieces(pt, c))
        for pt in (chess.ROOK, chess.BISHOP, chess.KNIGHT)
        for c in (chess.WHITE, chess.BLACK)
    )
    return queens == 0 or minors <= 2


# ── Feature computation from game metadata ─────────────────────────────────────

def _compute_features(games_data: list[dict], username: str) -> PlayerFeatures:
    f = PlayerFeatures(total_games_analyzed=len(games_data))
    if not games_data:
        return f

    uname = username.lower()
    wins = losses = draws = 0
    first_moves: list[str] = []
    eco_codes: list[str] = []
    clock_initials: list[float] = []

    for g in games_data:
        players = g.get("players", {})
        white_user = players.get("white", {}).get("user", {}).get("name", "").lower()
        is_white = white_user == uname

        winner = g.get("winner")
        if winner == "white":
            (wins if is_white else losses).__class__  # trick to avoid walrus
            if is_white:
                wins += 1
            else:
                losses += 1
        elif winner == "black":
            if not is_white:
                wins += 1
            else:
                losses += 1
        else:
            draws += 1

        # Opening ECO
        opening = g.get("opening", {})
        eco = opening.get("eco", "")
        if eco:
            eco_codes.append(eco)

        # First move
        moves_str = g.get("moves", "")
        if moves_str:
            parts = moves_str.split()
            if parts:
                first_moves.append(parts[0])

        # Clock
        clock = g.get("clock", {})
        if clock and "initial" in clock:
            clock_initials.append(clock["initial"])

    total = len(games_data)
    win_rate = wins / total if total else 0.5

    # Opening diversity (entropy proxy via unique first moves)
    first_move_counts = Counter(first_moves)
    n_unique = len(first_move_counts)
    f.opening_entropy = min(1.0, n_unique / 15.0)

    # ECO concentration
    eco_counts = Counter(eco_codes)
    if eco_codes:
        top1 = eco_counts.most_common(1)[0][1] / len(eco_codes)
        top3 = sum(c for _, c in eco_counts.most_common(3)) / len(eco_codes)
        f.top1_eco_share = top1
        f.top3_eco_share = top3

    # Aggression: high win rate + low draw rate = aggressive
    draw_rate = draws / total if total else 0.0
    f.aggression_score = max(0.0, min(1.0, win_rate * 0.8 + (1 - draw_rate) * 0.2))

    # Complexity preference: prefer shorter decisive games
    decisive = wins + losses
    if decisive > 0:
        f.complexity_preference = min(1.0, decisive / total)

    # Endgame conversion
    f.endgame_win_conversion_rate = win_rate
    f.endgame_accuracy = win_rate * 0.8 + 0.1  # rough proxy

    # Time pressure
    if clock_initials:
        avg = sum(clock_initials) / len(clock_initials)
        f.avg_clock_pct_at_move = min(1.0, avg / 600.0)
        f.time_pressure_move_rate = max(0.0, 1.0 - avg / 600.0)

    # Exchange rate proxy: high ECO diversity → more exchange variation
    f.exchange_rate = f.opening_entropy * 0.6 + 0.2

    return f


def _features_to_dict(f: PlayerFeatures) -> dict:
    return {
        "aggression": round(f.aggression_score, 3),
        "blunder_rate": round(f.blunder_rate_middlegame, 3),
        "opening_diversity": round(f.opening_entropy, 3),
        "endgame_accuracy": round(f.endgame_win_conversion_rate, 3),
        "time_pressure": round(f.time_pressure_move_rate, 3),
        "complexity": round(f.complexity_preference, 3),
        "exchange_rate": round(f.exchange_rate, 3),
        "eval_loss": round(f.mean_eval_loss_middlegame, 3),
    }


def _latest_rating(games_data: list[dict], username: str) -> int | None:
    uname = username.lower()
    for g in reversed(games_data):
        for color in ("white", "black"):
            p = g.get("players", {}).get(color, {})
            if p.get("user", {}).get("name", "").lower() == uname:
                r = p.get("rating")
                if r:
                    return int(r)
    return None
