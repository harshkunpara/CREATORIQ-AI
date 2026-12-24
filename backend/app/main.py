"""FastAPI entrypoint for CREATORIQ AI."""

from __future__ import annotations

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from backend.app.config import settings
from backend.app.db import CampaignRepository
from backend.app.routers import agents, campaign, creators, health, model_eval
from backend.app.services.orchestrator import MultiAgentOrchestrator


@asynccontextmanager
async def lifespan(app: FastAPI):
    app.state.repo = CampaignRepository()
    app.state.orchestrator = MultiAgentOrchestrator()
    yield


app = FastAPI(
    title="CREATORIQ AI API",
    description="AI-Native Influencer Campaign Intelligence & Budget Optimization Platform (EnCode 2027 | IIT Guwahati)",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list or ["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(health.router)
app.include_router(campaign.router)
app.include_router(creators.router)
app.include_router(agents.router)
app.include_router(model_eval.router)
