"""FastAPI entrypoint for CREATORIQ AI."""

from __future__ import annotations

import json
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from backend.app.config import RUNTIME_OVERRIDES, settings
from backend.app.db import CampaignRepository, DatabaseError
from backend.app.routers import agents, campaign, creators, health, model_eval
from backend.app.services.orchestrator import MultiAgentOrchestrator

ROOT_DIR = Path(__file__).resolve().parent.parent.parent
PROCESSED_DIR = ROOT_DIR / "data" / "processed"
ARTIFACTS_DIR = ROOT_DIR / "ml" / "artifacts"


def sync_initial_postgres_catalog(repo: CampaignRepository, orchestrator: MultiAgentOrchestrator) -> None:
    """Seed empty PostgreSQL/Supabase catalog tables once from local anonymized ML artifacts."""
    if repo.backend_kind != "postgresql":
        return
    if repo.count_creators() == 0:
        records = orchestrator.scored_creators.to_dict("records")
        repo.upsert_creators(records)
        manifest = json.loads((PROCESSED_DIR / "dataset_manifest.json").read_text(encoding="utf-8"))
        eval_data = json.loads((ARTIFACTS_DIR / "encode_evaluation.json").read_text(encoding="utf-8"))
        model_name = str(orchestrator.influencer_intel.metadata.get("best_model_name", "XGBoost Regressor"))
        repo.record_model_evaluation(model_name, manifest, eval_data)


@asynccontextmanager
async def lifespan(app: FastAPI):
    settings.validate_production_security()
    repo = CampaignRepository()
    orchestrator = MultiAgentOrchestrator()

    persisted_settings = repo.get_settings()
    RUNTIME_OVERRIDES["gemini_model"] = persisted_settings["gemini_model"]
    RUNTIME_OVERRIDES["default_max_creator_share_pct"] = persisted_settings["default_max_creator_share_pct"]
    RUNTIME_OVERRIDES["default_risk_tolerance"] = persisted_settings["default_risk_tolerance"]

    sync_initial_postgres_catalog(repo, orchestrator)

    app.state.repo = repo
    app.state.orchestrator = orchestrator
    yield


app = FastAPI(
    title="CREATORIQ AI API",
    description="AI-Native Influencer Campaign Intelligence & Budget Optimization Platform (EnCode 2027 | IIT Guwahati)",
    version="1.0.0",
    lifespan=lifespan,
)


@app.exception_handler(DatabaseError)
async def handle_database_error(request: Request, exc: DatabaseError) -> JSONResponse:
    return JSONResponse(status_code=503, content={"detail": str(exc)})


@app.middleware("http")
async def apply_security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "DENY")
    response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    if request.url.path.startswith("/api/settings") or request.url.path.startswith("/api/campaign"):
        response.headers.setdefault("Cache-Control", "no-store")
    return response


app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.trusted_cors_origins,
    allow_credentials=False,
    allow_methods=["GET", "POST", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type", "X-Gemini-Api-Key"],
    expose_headers=["Content-Disposition"],
)

app.include_router(health.router)
app.include_router(campaign.router)
app.include_router(creators.router)
app.include_router(agents.router)
app.include_router(model_eval.router)
