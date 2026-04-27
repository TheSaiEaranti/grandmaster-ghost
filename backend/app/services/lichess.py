import json

import httpx

LICHESS_API = "https://lichess.org/api"
# Lichess streams NDJSON line-by-line; 60 games can easily take 30-60s
_TIMEOUT = httpx.Timeout(90.0, connect=10.0)


async def fetch_games(username: str, max_games: int = 200) -> list[dict]:
    games: list[dict] = []
    async with httpx.AsyncClient(timeout=_TIMEOUT, follow_redirects=True) as client:
        async with client.stream(
            "GET",
            f"{LICHESS_API}/games/user/{username}",
            params={"max": max_games, "pgnInJson": True, "evals": False},
            headers={"Accept": "application/x-ndjson"},
        ) as resp:
            resp.raise_for_status()
            async for line in resp.aiter_lines():
                line = line.strip()
                if line:
                    try:
                        games.append(json.loads(line))
                    except json.JSONDecodeError:
                        pass
    return games


async def fetch_player_info(username: str) -> dict:
    async with httpx.AsyncClient(timeout=_TIMEOUT, follow_redirects=True) as client:
        resp = await client.get(f"{LICHESS_API}/user/{username}")
        resp.raise_for_status()
        return resp.json()
