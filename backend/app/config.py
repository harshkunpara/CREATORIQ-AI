"""Runtime configuration for CREATORIQ AI backend."""

from __future__ import annotations

import os
from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict

ROOT_DIR = Path(__file__).resolve().parent.parent.parent

DEFAULT_DEV_CORS_ORIGINS = [
    "http://localhost:3000",
    "http://127.0.0.1:3000",
]
SUPPORTED_GEMINI_MODELS = ("gemini-helium", "gemini-4-neon", "gemini-4-carbon")


def sanitize_api_key(raw: str | None) -> str:
    """Validate and trim a caller-supplied or env API key without logging or persisting it."""
    if not raw:
        return ""
    cleaned = raw.strip()
    if not cleaned or len(cleaned) > 256:
        return ""
    if any(ord(ch) < 32 or ord(ch) > 126 for ch in cleaned):
        return ""
    return cleaned


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=str(ROOT_DIR / ".env"), extra="ignore")

    app_env: str = "development"
    backend_host: str = "127.0.0.1"
    backend_port: int = 8000
    cors_origins: str = "http://localhost:3000,http://127.0.0.1:3000"

    database_url: str = ""
    sqlite_path: str = str(ROOT_DIR / "creatoriq.db")
    supabase_url: str = ""
    supabase_publishable_key: str = ""
    supabase_secret_key: str = ""

    gemini_api_key: str = ""
    gemini_model: str = "gemini-helium"

    default_max_creator_share_pct: float = 35.0
    default_risk_tolerance: str = "moderate"  # strict | moderate | permissive

    @property
    def cors_origin_list(self) -> list[str]:
        origins: list[str] = []
        for item in self.cors_origins.split(","):
            norm = item.strip().rstrip("/")
            if norm and norm != "*":
                origins.append(norm)
        return origins

    @property
    def trusted_cors_origins(self) -> list[str]:
        """Return strictly non-wildcard origins; fail fast in production if unconfigured or wildcarded."""
        raw_items = [x.strip() for x in self.cors_origins.split(",") if x.strip()]
        has_wildcard = any("*" in x for x in raw_items)
        origins = self.cors_origin_list
        if self.app_env.strip().lower() == "production":
            if has_wildcard or not origins:
                raise ValueError(
                    "CORS_ORIGINS must explicitly list trusted origin URLs in production; wildcards (*) are disallowed."
                )
            return origins
        return origins or list(DEFAULT_DEV_CORS_ORIGINS)

    def validate_production_security(self) -> None:
        _ = self.trusted_cors_origins


settings = Settings()


def get_server_gemini_api_key() -> str:
    """Read optional Gemini API key strictly from process environment / settings (never request-mutable)."""
    return sanitize_api_key(os.getenv("GEMINI_API_KEY") or settings.gemini_api_key)


# Non-secret runtime operational defaults only (never stores API keys or credentials)
RUNTIME_OVERRIDES: dict[str, object] = {
    "gemini_model": (
        os.getenv("GEMINI_MODEL", settings.gemini_model).strip()
        if os.getenv("GEMINI_MODEL", settings.gemini_model).strip() in SUPPORTED_GEMINI_MODELS
        else "gemini-helium"
    ),
    "default_max_creator_share_pct": settings.default_max_creator_share_pct,
    "default_risk_tolerance": settings.default_risk_tolerance,
}
