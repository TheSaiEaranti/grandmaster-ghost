from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    database_url: str = "postgresql+asyncpg://postgres:password@db:5432/grandmaster_ghost"
    redis_url: str = "redis://redis:6379"
    anthropic_api_key: str = ""
    stockfish_path: str = "/usr/games/stockfish"

    model_config = {"env_file": ".env"}


settings = Settings()
