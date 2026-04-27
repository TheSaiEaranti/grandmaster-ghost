from dataclasses import dataclass
from datetime import datetime

import chess.pgn
import io


@dataclass
class ParsedGame:
    platform_game_id: str
    pgn: str
    white_username: str
    black_username: str
    result: str
    time_control: str | None
    opening_name: str | None
    opening_eco: str | None
    played_at: datetime | None
    moves_uci: list[str]


def parse_pgn(pgn_text: str, platform_game_id: str) -> ParsedGame:
    game = chess.pgn.read_game(io.StringIO(pgn_text))
    if game is None:
        raise ValueError("Invalid PGN")

    headers = game.headers
    board = game.board()
    moves_uci: list[str] = []
    for move in game.mainline_moves():
        moves_uci.append(move.uci())
        board.push(move)

    date_str = headers.get("Date", "")
    played_at: datetime | None = None
    try:
        played_at = datetime.strptime(date_str, "%Y.%m.%d")
    except ValueError:
        pass

    return ParsedGame(
        platform_game_id=platform_game_id,
        pgn=pgn_text,
        white_username=headers.get("White", ""),
        black_username=headers.get("Black", ""),
        result=headers.get("Result", "*"),
        time_control=headers.get("TimeControl"),
        opening_name=headers.get("Opening"),
        opening_eco=headers.get("ECO"),
        played_at=played_at,
        moves_uci=moves_uci,
    )
