"""Model Evaluation & Runtime Settings Router (persisted non-secret defaults; per-request API key)."""

from __future__ import annotations

import json
from pathlib import Path
from fastapi import APIRouter, Header, Request

from backend.app.config import RUNTIME_OVERRIDES, get_server_gemini_api_key, sanitize_api_key
from backend.app.schemas import SettingsUpdateRequest

ROOT_DIR = Path(__file__).resolve().parent.parent.parent.parent
PROCESSED_DIR = ROOT_DIR / "data" / "processed"
ARTIFACTS_DIR = ROOT_DIR / "ml" / "artifacts"

router = APIRouter(prefix="/api", tags=["evaluation-and-settings"])


@router.get("/model/evaluation")
def get_model_evaluation() -> dict:
    eval_data = json.loads((ARTIFACTS_DIR / "encode_evaluation.json").read_text(encoding="utf-8"))
    manifest = json.loads((PROCESSED_DIR / "dataset_manifest.json").read_text(encoding="utf-8"))
    return {
        "evaluation": eval_data,
        "dataset_manifest": manifest,
    }


def _build_settings_response(persisted: dict, x_gemini_api_key: str | None) -> dict:
    request_key = sanitize_api_key(x_gemini_api_key)
    server_key = get_server_gemini_api_key()
    has_key = bool(request_key or server_key)
    key_source = "request_header" if request_key else ("server_env" if server_key else "none")
    model = str(persisted.get("gemini_model", "gemini-helium"))
    return {
        "llm_configured": has_key,
        "key_source": key_source,
        "llm_mode": f"gemini_live ({model})" if has_key else "deterministic_fallback (no GEMINI_API_KEY configured)",
        "gemini_model": model,
        "default_max_creator_share_pct": float(persisted.get("default_max_creator_share_pct", 35.0)),
        "default_risk_tolerance": str(persisted.get("default_risk_tolerance", "moderate")),
    }


@router.get("/settings")
def get_settings(
    request: Request,
    x_gemini_api_key: str | None = Header(default=None, max_length=256),
) -> dict:
    persisted = request.app.state.repo.get_settings()
    RUNTIME_OVERRIDES["gemini_model"] = persisted["gemini_model"]
    RUNTIME_OVERRIDES["default_max_creator_share_pct"] = persisted["default_max_creator_share_pct"]
    RUNTIME_OVERRIDES["default_risk_tolerance"] = persisted["default_risk_tolerance"]
    return _build_settings_response(persisted, x_gemini_api_key)


@router.post("/settings")
def update_settings(
    req: SettingsUpdateRequest,
    request: Request,
    x_gemini_api_key: str | None = Header(default=None, max_length=256),
) -> dict:
    persisted = request.app.state.repo.update_settings(
        gemini_model=req.gemini_model,
        default_max_creator_share_pct=req.default_max_creator_share_pct,
        default_risk_tolerance=req.default_risk_tolerance,
    )
    RUNTIME_OVERRIDES["gemini_model"] = persisted["gemini_model"]
    RUNTIME_OVERRIDES["default_max_creator_share_pct"] = persisted["default_max_creator_share_pct"]
    RUNTIME_OVERRIDES["default_risk_tolerance"] = persisted["default_risk_tolerance"]
    return _build_settings_response(persisted, x_gemini_api_key)
