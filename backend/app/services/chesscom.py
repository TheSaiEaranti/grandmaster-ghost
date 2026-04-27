import httpx

CHESSCOM_API = "https://api.chess.com/pub"
_HEADERS = {"User-Agent": "GrandmasterGhost/0.1"}


async def fetch_recent_games(username: str, max_games: int = 60) -> list[dict]:
    """Fetch up to max_games recent Chess.com games, newest-first via archive pagination."""
    async with httpx.AsyncClient(timeout=30.0, follow_redirects=True) as client:
        resp = await client.get(
            f"{CHESSCOM_API}/player/{username}/games/archives",
            headers=_HEADERS,
        )
        resp.raise_for_status()
        archives: list[str] = resp.json().get("archives", [])

        games: list[dict] = []
        for archive_url in reversed(archives):
            try:
                ar = await client.get(archive_url, headers=_HEADERS)
                ar.raise_for_status()
            except httpx.HTTPStatusError:
                continue
            month_games = [g for g in ar.json().get("games", []) if g.get("rules") == "chess"]
            games.extend(month_games)
            if len(games) >= max_games:
                break

        return games[:max_games]


# Kept for any callers that still need explicit year/month
async def fetch_games(username: str, year: int, month: int) -> list[dict]:
    async with httpx.AsyncClient(timeout=30.0, follow_redirects=True) as client:
        resp = await client.get(
            f"{CHESSCOM_API}/player/{username}/games/{year}/{month:02d}",
            headers=_HEADERS,
        )
        resp.raise_for_status()
        return resp.json().get("games", [])


async def fetch_player_info(username: str) -> dict:
    async with httpx.AsyncClient(timeout=30.0, follow_redirects=True) as client:
        resp = await client.get(
            f"{CHESSCOM_API}/player/{username}",
            headers=_HEADERS,
        )
        resp.raise_for_status()
        return resp.json()
