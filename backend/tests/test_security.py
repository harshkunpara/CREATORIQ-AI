"""Security tests covering CORS restrictions, per-request API keys, and input validation."""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from backend.app.config import Settings
from backend.app.main import app


def test_cors_settings_reject_wildcards_in_production() -> None:
    with pytest.raises(ValueError):
        _ = Settings(app_env="production", cors_origins="*").trusted_cors_origins
    with pytest.raises(ValueError):
        _ = Settings(app_env="production", cors_origins="").trusted_cors_origins

    prod_origins = Settings(
        app_env="production",
        cors_origins="https://creatoriq.example.com/, https://staging.creatoriq.example.com",
    ).trusted_cors_origins
    assert prod_origins == ["https://creatoriq.example.com", "https://staging.creatoriq.example.com"]

    dev_origins = Settings(app_env="development", cors_origins="*").trusted_cors_origins
    assert "*" not in dev_origins
    assert dev_origins == ["http://localhost:3000", "http://127.0.0.1:3000"]


def test_security_headers_cors_and_per_request_key_isolation(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    monkeypatch.setattr("backend.app.config.settings.gemini_api_key", "")

    with TestClient(app) as client:
        # 1. Process-global gemini_api_key mutation via POST /api/settings must be rejected
        bad_settings = client.post("/api/settings", json={"gemini_api_key": "AIzaShouldBeRejected"})
        assert bad_settings.status_code == 422

        # 2. Per-request X-Gemini-Api-Key works without leaking key or mutating state
        hdr_get = client.get("/api/settings", headers={"X-Gemini-Api-Key": "AIzaEphemeralTestKey123"})
        assert hdr_get.status_code == 200
        body = hdr_get.json()
        assert body["llm_configured"] is True
        assert body["key_source"] == "request_header"
        assert "AIzaEphemeralTestKey123" not in hdr_get.text

        # Subsequent caller without header must NOT inherit previous caller's key
        anon_get = client.get("/api/settings")
        assert anon_get.status_code == 200
        assert anon_get.json()["llm_configured"] is False
        assert anon_get.json()["key_source"] == "none"

        # 3. Security headers & CORS origin enforcement
        evil_preflight = client.options(
            "/api/health",
            headers={
                "Origin": "https://evil.example.com",
                "Access-Control-Request-Method": "GET",
            },
        )
        assert evil_preflight.headers.get("access-control-allow-origin") is None
        assert evil_preflight.headers.get("access-control-allow-credentials") != "true"

        good_preflight = client.options(
            "/api/health",
            headers={
                "Origin": "http://localhost:3000",
                "Access-Control-Request-Method": "GET",
            },
        )
        assert good_preflight.headers.get("access-control-allow-origin") == "http://localhost:3000"
        assert good_preflight.headers.get("access-control-allow-credentials") != "true"

        h = client.get("/api/health")
        assert h.headers.get("x-content-type-options") == "nosniff"
        assert h.headers.get("x-frame-options") == "DENY"

        # 4. Input validation boundaries
        assert client.post("/api/campaign/analyze", json={"prompt": "        "}).status_code == 422
        assert client.get("/api/creators/invalid$creator").status_code == 422
        assert client.get("/api/campaign/bad_id$pdf/export/pdf").status_code == 422
        assert (
            client.post(
                "/api/campaign/recalculate",
                json={
                    "new_budget_inr": 600_000,
                    "pinned_creator_ids": ["CR-IN-0001"],
                    "excluded_creator_ids": ["CR-IN-0001"],
                },
            ).status_code
            == 422
        )
