"""Runtime configuration for CREATORIQ AI backend."""

from __future__ import annotations

import os
from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict

ROOT_DIR = Path(__file__).resolve().parent.parent.parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=str(ROOT_DIR / ".env"), extra="ignore")

    app_env: str = "development"
    backend_host: str = "127.0.0.1"
    backend_port: int = 8000
    cors_origins: str = "http://localhost:3000,http://127.0.0.1:3000"

    database_url: str = ""
    sqlite_path: str = str(ROOT_DIR / "creatoriq.db")

    gemini_api_key: str = ""
    gemini_model: str = "gemini-helium"

    default_max_creator_share_pct: float = 35.0
    default_risk_tolerance: str = "moderate"  # strict | moderate | permissive

    @property
    def cors_origin_list(self) -> list[str]:
        return [x.strip() for x in self.cors_origins.split(",") if x.strip()]


settings = Settings()

# In-memory runtime settings overrides (never written to git)
RUNTIME_OVERRIDES: dict[str, object] = {
    "gemini_api_key": os.getenv("GEMINI_API_KEY", settings.gemini_api_key),
    "gemini_model": os.getenv("GEMINI_MODEL", settings.gemini_model),
    "default_max_creator_share_pct": settings.default_max_creator_share_pct,
    "default_risk_tolerance": settings.default_risk_tolerance,
}
