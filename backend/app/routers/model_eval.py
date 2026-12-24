"""Model Evaluation & Runtime Settings Router."""

from __future__ import annotations

import json
from pathlib import Path
from fastapi import APIRouter

from backend.app.config import RUNTIME_OVERRIDES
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


@router.get("/settings")
def get_settings() -> dict:
    has_key = bool(str(RUNTIME_OVERRIDES.get("gemini_api_key") or "").strip())
    return {
        "llm_configured": has_key,
        "llm_mode": f"gemini_live ({RUNTIME_OVERRIDES.get('gemini_model')})" if has_key else "deterministic_fallback (no GEMINI_API_KEY configured)",
        "gemini_model": RUNTIME_OVERRIDES.get("gemini_model", "gemini-helium"),
        "default_max_creator_share_pct": RUNTIME_OVERRIDES.get("default_max_creator_share_pct", 35.0),
        "default_risk_tolerance": RUNTIME_OVERRIDES.get("default_risk_tolerance", "moderate"),
    }


@router.post("/settings")
def update_settings(req: SettingsUpdateRequest) -> dict:
    if req.gemini_api_key is not None:
        RUNTIME_OVERRIDES["gemini_api_key"] = req.gemini_api_key.strip()
    if req.gemini_model is not None and req.gemini_model.strip():
        RUNTIME_OVERRIDES["gemini_model"] = req.gemini_model.strip()
    if req.default_max_creator_share_pct is not None:
        RUNTIME_OVERRIDES["default_max_creator_share_pct"] = float(req.default_max_creator_share_pct)
    if req.default_risk_tolerance is not None:
        RUNTIME_OVERRIDES["default_risk_tolerance"] = req.default_risk_tolerance
    return get_settings()
