"""Health & system readiness router."""

from __future__ import annotations

import json
from pathlib import Path
from fastapi import APIRouter, Request

ROOT_DIR = Path(__file__).resolve().parent.parent.parent.parent
PROCESSED_DIR = ROOT_DIR / "data" / "processed"
ARTIFACTS_DIR = ROOT_DIR / "ml" / "artifacts"

router = APIRouter(prefix="/api", tags=["health"])


@router.get("/health")
def get_health(request: Request) -> dict:
    orchestrator = request.app.state.orchestrator
    repo = request.app.state.repo
    repo.ping()
    manifest = json.loads((PROCESSED_DIR / "dataset_manifest.json").read_text(encoding="utf-8"))
    model_meta = json.loads((ARTIFACTS_DIR / "model_metadata.json").read_text(encoding="utf-8"))
    return {
        "status": "ok",
        "service": "CREATORIQ AI Backend",
        "version": "1.0.0",
        "database_backend": repo.backend_kind,
        "database_status": "ok",
        "primary_ml_model": model_meta["best_model_name"],
        "total_creators_loaded": int(len(orchestrator.scored_creators)),
        "total_dedup_posts": manifest["counts"]["total_dedup_posts"],
    }
