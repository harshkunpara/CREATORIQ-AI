"""Trend Intelligence & Standalone Specialist Agent Endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Query, Request

from backend.app.schemas import CampaignAuditorRequest, InfluencerIntelRequest, TrendScoutRequest

router = APIRouter(prefix="/api", tags=["trends-and-agents"])


@router.get("/trends")
def get_trends(request: Request, horizon_weeks: int = Query(default=8, ge=4, le=16)) -> dict:
    return request.app.state.orchestrator.trend_scout.analyze_all_trends(horizon_weeks=horizon_weeks)


@router.post("/agents/trend-scout")
def run_trend_scout_agent(req: TrendScoutRequest, request: Request) -> dict:
    return request.app.state.orchestrator.trend_scout.analyze_all_trends(
        horizon_weeks=req.horizon_weeks,
        focus_niches=req.topics,
    )


@router.post("/agents/influencer-intel")
def run_influencer_intel_agent(req: InfluencerIntelRequest, request: Request) -> dict:
    orchestrator = request.app.state.orchestrator
    df = orchestrator.scored_creators.copy()
    if req.creator_ids:
        df = df[df["creator_id"].isin(req.creator_ids)]
    if req.niche_filter:
        df = df[df["primary_niche"] == req.niche_filter]
    df = df.sort_values(["pred_eng_median", "post_count"], ascending=[False, False]).head(req.limit)

    predictions = []
    for _, row in df.iterrows():
        exp = orchestrator.influencer_intel.explain_single_creator(row)
        predictions.append(
            {
                "creator_id": row["creator_id"],
                "display_label": row["display_label"],
                "primary_niche": row["primary_niche"],
                "post_count": int(row["post_count"]),
                "predicted_views_low80": int(row["pred_views_low80"]),
                "predicted_views_median": int(row["pred_views_median"]),
                "predicted_views_high80": int(row["pred_views_high80"]),
                "predicted_engagements_median": int(row["pred_eng_median"]),
                "predicted_engagement_rate_pct": float(row["pred_eng_rate_pct"]),
                "model_confidence_tier": exp["model_confidence_tier"],
                "data_quality_tier": exp["data_quality_tier"],
                "top_feature_attributions": exp["attributions"],
                "what_could_go_wrong": exp["what_could_go_wrong"],
            }
        )
    return {
        "model": orchestrator.influencer_intel.metadata["best_model_name"],
        "count": len(predictions),
        "predictions": predictions,
    }


@router.post("/agents/campaign-auditor")
def run_campaign_auditor_agent(req: CampaignAuditorRequest, request: Request) -> dict:
    return request.app.state.orchestrator.auditor.audit_creators(
        creator_ids=req.creator_ids or None,
        niche_filter=req.niche_filter,
        limit=req.limit,
    )
