from functools import lru_cache
from typing import Literal

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


def normalize_database_url(value: str) -> str:
    """Accept plain postgres:// URLs (Render/Neon) and use psycopg 3."""
    if value.startswith("postgres://"):
        return value.replace("postgres://", "postgresql+psycopg://", 1)
    if value.startswith("postgresql://"):
        return value.replace("postgresql://", "postgresql+psycopg://", 1)
    return value


class Settings(BaseSettings):
    """Application configuration, loaded from environment variables / .env."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    app_name: str = "REPLOG API"
    environment: Literal["development", "test", "production"] = "development"
    api_prefix: str = "/api"

    database_url: str = (
        "postgresql+psycopg://replog:replog_dev_password@127.0.0.1:5433/replog"
    )
    test_database_url: str = (
        "postgresql+psycopg://replog:replog_dev_password@127.0.0.1:5433/replog_test"
    )

    secret_key: str = "dev-only-secret-change-me"
    secret_key_previous: str = ""
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 60 * 24 * 7

    cookie_name: str = "replog_session"
    cookie_secure: bool = False
    cookie_samesite: Literal["lax", "strict", "none"] = "lax"

    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"
    timezone: str = "Asia/Kolkata"

    max_entries_per_session: int = 5
    max_weight_kg: float = 1000.0
    max_reps: int = 1000
    default_target_reps: int = 10

    @field_validator("database_url", "test_database_url")
    @classmethod
    def _normalize_database_url(cls, value: str) -> str:
        """Accept plain postgres:// URLs (Render/Neon) and use psycopg 3."""
        return normalize_database_url(value)

    @property
    def cors_origin_list(self) -> list[str]:
        """Configured origins without whitespace or trailing slashes.

        Browsers send the Origin header as scheme://host[:port], so a trailing
        slash in CORS_ORIGINS silently never matches.
        """
        return [
            origin.strip().rstrip("/")
            for origin in self.cors_origins.split(",")
            if origin.strip()
        ]

    @property
    def is_production(self) -> bool:
        return self.environment == "production"


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
