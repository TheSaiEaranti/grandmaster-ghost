"""
Encodes a chess position (FEN) into a 256-dim normalized vector for pgvector
similarity search. Uses a fixed random projection (seed 99) distinct from
the style fingerprint projection (seed 42).
"""

import numpy as np
import chess

_INPUT_DIM = 128
_OUTPUT_DIM = 256
_rng = np.random.default_rng(99)
_PROJECTION: np.ndarray = _rng.standard_normal((_OUTPUT_DIM, _INPUT_DIM)).astype(np.float32)


def encode_position(fen: str) -> list[float]:
    """Return a 256-dim L2-normalized vector representing a board position."""
    board = chess.Board(fen)
    raw = np.array(_board_features(board), dtype=np.float32)
    norm = np.linalg.norm(raw)
    if norm > 0:
        raw = raw / norm
    projected = _PROJECTION @ raw
    proj_norm = np.linalg.norm(projected)
    if proj_norm > 0:
        projected = projected / proj_norm
    return projected.tolist()


def _board_features(board: chess.Board) -> list[float]:
    features: list[float] = []

    # ── 64 squares: piece_type * color_sign / 6 ───────────────────────────────
    for sq in chess.SQUARES:
        p = board.piece_at(sq)
        if p is None:
            features.append(0.0)
        elif p.color == chess.WHITE:
            features.append(p.piece_type / 6.0)
        else:
            features.append(-p.piece_type / 6.0)
    # 64 features

    # ── Piece counts per type per color (10) ──────────────────────────────────
    piece_vals = {chess.PAWN: 1, chess.KNIGHT: 3, chess.BISHOP: 3,
                  chess.ROOK: 5, chess.QUEEN: 9}
    for color in (chess.WHITE, chess.BLACK):
        for pt in piece_vals:
            features.append(len(board.pieces(pt, color)) / 8.0)

    # ── Material balance + phase (2) ──────────────────────────────────────────
    wm = sum(len(board.pieces(pt, chess.WHITE)) * v for pt, v in piece_vals.items())
    bm = sum(len(board.pieces(pt, chess.BLACK)) * v for pt, v in piece_vals.items())
    features.append((wm - bm) / 39.0)
    features.append(1.0 - (wm + bm) / 78.0)  # 1.0 = endgame

    # ── Game metadata (4) ─────────────────────────────────────────────────────
    features.append(min(board.fullmove_number / 80.0, 1.0))
    features.append(1.0 if board.turn == chess.WHITE else 0.0)
    features.append(1.0 if board.is_check() else 0.0)
    features.append(min(len(list(board.legal_moves)) / 60.0, 1.0))

    # ── Castling rights (4) ───────────────────────────────────────────────────
    features.extend([
        1.0 if board.has_kingside_castling_rights(chess.WHITE) else 0.0,
        1.0 if board.has_queenside_castling_rights(chess.WHITE) else 0.0,
        1.0 if board.has_kingside_castling_rights(chess.BLACK) else 0.0,
        1.0 if board.has_queenside_castling_rights(chess.BLACK) else 0.0,
    ])

    # ── King positions file + rank (4) ────────────────────────────────────────
    wk = board.king(chess.WHITE) or 0
    bk = board.king(chess.BLACK) or 0
    features.extend([
        (wk % 8) / 7.0, (wk // 8) / 7.0,
        (bk % 8) / 7.0, (bk // 8) / 7.0,
    ])

    # ── Pawn file distribution (16) ───────────────────────────────────────────
    for color in (chess.WHITE, chess.BLACK):
        files = [0] * 8
        for sq in board.pieces(chess.PAWN, color):
            files[sq % 8] += 1
        features.extend(f / 2.0 for f in files)

    # ── Center attacks d4,d5,e4,e5 × 2 colors (8) ────────────────────────────
    for sq in (chess.D4, chess.D5, chess.E4, chess.E5):
        features.append(1.0 if board.is_attacked_by(chess.WHITE, sq) else 0.0)
        features.append(1.0 if board.is_attacked_by(chess.BLACK, sq) else 0.0)

    # ── Open files — no pawn on that file (8) ────────────────────────────────
    all_pawn_files = {sq % 8
                      for sq in board.pieces(chess.PAWN, chess.WHITE)
                      | board.pieces(chess.PAWN, chess.BLACK)}
    for f in range(8):
        features.append(0.0 if f in all_pawn_files else 1.0)

    # Running total: 64+10+2+4+4+4+16+8+8 = 120 → pad to 128
    while len(features) < _INPUT_DIM:
        features.append(0.0)

    return features[:_INPUT_DIM]
