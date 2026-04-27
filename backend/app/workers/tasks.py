"""
RQ background tasks.

Enqueue with:
    from app.workers.tasks import ingestion_queue
    ingestion_queue.enqueue(ingest_player, player_id="...", platform="lichess", username="...")
"""

import redis as sync_redis
from rq import Queue

from app.core.config import settings

_conn = sync_redis.from_url(settings.redis_url)

ingestion_queue = Queue("ingestion", connection=_conn)
analysis_queue = Queue("analysis", connection=_conn)


def ingest_player(player_id: str, platform: str, username: str) -> None:
    # TODO: Week 1 — pull games from Lichess/Chess.com, store raw PGNs
    print(f"[ingest_player] {platform}/{username} player_id={player_id}")


def analyse_game(game_id: str) -> None:
    # TODO: Week 2 — run every position through Stockfish, store results
    print(f"[analyse_game] game_id={game_id}")


def compute_fingerprint(player_id: str) -> None:
    # TODO: Week 3 — aggregate positions → features → 256-dim vector
    print(f"[compute_fingerprint] player_id={player_id}")
