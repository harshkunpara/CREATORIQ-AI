"""Creators directory & individual creator ML intelligence router."""

from __future__ import annotations

import json
from typing import Literal

from fastapi import APIRouter, HTTPException, Path, Query, Request

router = APIRouter(prefix="/api/creators", tags=["creators"])

CreatorIdPath = Path(..., min_length=3, max_length=40, pattern=r"^[A-Za-z0-9_-]+$")
SortColumn = Literal[
    "pred_eng_median",
    "pred_views_median",
    "estimated_followers",
    "estimated_cost_inr",
    "post_count",
    "consistency_score",
]


@router.get("")
def list_creators(
    request: Request,
    search: str = Query(default="", max_length=80),
    niche: str = Query(default="", max_length=64, pattern=r"^[A-Za-z0-9 &/_-]*$"),
    region: Literal["", "IN", "US", "GB"] = Query(default=""),
    tier: str = Query(default="", max_length=24, pattern=r"^[A-Za-z0-9 _-]*$"),
    risk_label: Literal[
        "",
        "LOW_RISK",
        "ELEVATED_RISK_SIGNAL",
        "HIGH_RISK_SIGNAL",
        "INSUFFICIENT_EVIDENCE",
    ] = Query(default=""),
    sort_by: SortColumn = Query(default="pred_eng_median"),
    limit: int = Query(default=40, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
) -> dict:
    orchestrator = request.app.state.orchestrator
    df = orchestrator.scored_creators.copy()

    if search.strip():
        q = search.strip().lower()
        mask = (
            df["creator_id"].str.lower().str.contains(q, regex=False)
            | df["display_label"].str.lower().str.contains(q, regex=False)
            | df["primary_niche"].str.lower().str.contains(q, regex=False)
            | df["topic_keywords"].str.lower().str.contains(q, regex=False)
        )
        df = df[mask]
    if niche:
        df = df[df["primary_niche"] == niche]
    if region:
        df = df[df["region"] == region]
    if tier:
        df = df[df["tier"] == tier]
    if risk_label:
        df = df[df["auditor_risk_label"] == risk_label]

    df = df.sort_values([sort_by, "post_count"], ascending=[False, False])
    total = int(len(df))
    page = df.iloc[offset : offset + limit]

    items = []
    for _, r in page.iterrows():
        items.append(
            {
                "creator_id": r["creator_id"],
                "display_label": r["display_label"],
                "region": r["region"],
                "primary_category": r["primary_category"],
                "primary_niche": r["primary_niche"],
                "tier": r["tier"],
                "post_count": int(r["post_count"]),
                "estimated_followers": int(r["estimated_followers"]),
                "follower_source": r["follower_source"],
                "estimated_cost_inr": int(r["estimated_cost_inr"]),
                "cost_basis_note": r["cost_basis_note"],
                "predicted_views_median": int(r["pred_views_median"]),
                "predicted_views_low80": int(r["pred_views_low80"]),
                "predicted_views_high80": int(r["pred_views_high80"]),
                "predicted_engagements_median": int(r["pred_eng_median"]),
                "predicted_engagement_rate_pct": float(r["pred_eng_rate_pct"]),
                "auditor_risk_label": r["auditor_risk_label"],
                "auditor_consistency_score": int(r["consistency_score"]),
            }
        )

    return {
        "total": total,
        "limit": limit,
        "offset": offset,
        "available_niches": sorted(orchestrator.scored_creators["primary_niche"].unique().tolist()),
        "items": items,
    }


@router.get("/{creator_id}")
def get_creator_detail(
    request: Request,
    creator_id: str = CreatorIdPath,
) -> dict:
    orchestrator = request.app.state.orchestrator
    df = orchestrator.scored_creators
    sub = df[df["creator_id"] == creator_id]
    if sub.empty:
        raise HTTPException(status_code=404, detail=f"Creator '{creator_id}' not found.")

    row = sub.iloc[0]
    exp = orchestrator.influencer_intel.explain_single_creator(row)
    history = orchestrator.influencer_intel.get_creator_post_history(creator_id, limit=30)
    signals = json.loads(row["auditor_risk_signals"]) if isinstance(row.get("auditor_risk_signals"), str) else []
    kws = json.loads(row["topic_keywords"]) if isinstance(row.get("topic_keywords"), str) else []

    return {
        "creator_id": row["creator_id"],
        "display_label": row["display_label"],
        "region": row["region"],
        "primary_category": row["primary_category"],
        "primary_niche": row["primary_niche"],
        "tier": row["tier"],
        "post_count": int(row["post_count"]),
        "estimated_followers": int(row["estimated_followers"]),
        "follower_source": row["follower_source"],
        "estimated_cost_inr": int(row["estimated_cost_inr"]),
        "cost_basis_note": row["cost_basis_note"],
        "median_views_historical": int(row["median_views"]),
        "mean_views_historical": int(row["mean_views"]),
        "views_cv": float(row["views_cv"]),
        "predicted_views_median": int(row["pred_views_median"]),
        "predicted_views_low80": int(row["pred_views_low80"]),
        "predicted_views_high80": int(row["pred_views_high80"]),
        "predicted_engagements_median": int(row["pred_eng_median"]),
        "predicted_engagements_low80": int(row["pred_eng_low80"]),
        "predicted_engagements_high80": int(row["pred_eng_high80"]),
        "predicted_engagement_rate_pct": float(row["pred_eng_rate_pct"]),
        "model_confidence_tier": exp["model_confidence_tier"],
        "data_quality_tier": exp["data_quality_tier"],
        "top_feature_attributions": exp["attributions"],
        "what_could_go_wrong": exp["what_could_go_wrong"],
        "auditor_risk_label": row["auditor_risk_label"],
        "auditor_anomaly_score": float(row["auditor_anomaly_score"]),
        "auditor_consistency_score": int(row["consistency_score"]),
        "auditor_risk_signals": signals,
        "topic_keywords": kws,
        "post_history": history,
    }
