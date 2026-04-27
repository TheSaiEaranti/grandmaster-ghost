import anthropic

from app.agent.prompts import COMMENTARY_SYSTEM, COMMENTARY_USER, MIRROR_COACH_SYSTEM, MIRROR_COACH_USER
from app.core.config import settings


async def generate_commentary(
    player_name: str,
    color: str,
    move: str,
    fen: str,
    reasoning: str,
) -> str:
    client = anthropic.AsyncAnthropic(api_key=settings.anthropic_api_key)

    resp = await client.messages.create(
        model="claude-haiku-4-5",
        max_tokens=128,
        system=COMMENTARY_SYSTEM,
        messages=[
            {
                "role": "user",
                "content": COMMENTARY_USER.format(
                    player_name=player_name,
                    color=color,
                    move=move,
                    fen=fen,
                    reasoning=reasoning,
                ),
            }
        ],
    )

    return resp.content[0].text.strip()


async def stream_commentary(
    player_name: str,
    color: str,
    move: str,
    fen: str,
    reasoning: str,
):
    """Async generator that yields commentary text chunks for WebSocket streaming."""
    client = anthropic.AsyncAnthropic(api_key=settings.anthropic_api_key)

    async with client.messages.stream(  # type: ignore[call-overload]
        model="claude-haiku-4-5",
        max_tokens=128,
        system=COMMENTARY_SYSTEM,
        messages=[
            {
                "role": "user",
                "content": COMMENTARY_USER.format(
                    player_name=player_name,
                    color=color,
                    move=move,
                    fen=fen,
                    reasoning=reasoning,
                ),
            }
        ],
    ) as stream:
        async for text in stream.text_stream:
            yield text


async def generate_mirror_commentary(
    player_name: str,
    human_move: str,
    ghost_move: str,
    same: bool,
    reasoning: str,
) -> str:
    client = anthropic.AsyncAnthropic(api_key=settings.anthropic_api_key)

    same_line = (
        "The player made the SAME move their ghost would have — reinforcing an existing pattern."
        if same
        else f"The player deviated from their historical tendency."
    )

    resp = await client.messages.create(
        model="claude-haiku-4-5",
        max_tokens=128,
        system=MIRROR_COACH_SYSTEM,
        messages=[
            {
                "role": "user",
                "content": MIRROR_COACH_USER.format(
                    human_move=human_move,
                    player_name=player_name,
                    ghost_move=ghost_move,
                    reasoning=reasoning,
                    same_line=same_line,
                ),
            }
        ],
    )

    return resp.content[0].text.strip()
