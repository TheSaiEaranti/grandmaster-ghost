from fastapi import APIRouter

router = APIRouter()


@router.get("")
async def list_games():
    return []


@router.get("/{game_id}")
async def get_game(game_id: str):
    return {"game_id": game_id}


@router.get("/{game_id}/moves")
async def get_game_moves(game_id: str):
    return {"game_id": game_id, "moves": []}
