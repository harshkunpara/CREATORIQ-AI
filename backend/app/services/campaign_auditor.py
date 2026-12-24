"""
Campaign Auditor Agent Service (CREATORIQ AI).
Loads Isolation Forest + peer-normalized risk signals to assess engagement consistency,
surface statistical anomaly signals (never fraud accusations), flag insufficient evidence,
and evaluate brand-category suitability.
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import pandas as pd

ROOT_DIR = Path(__file__).resolve().parent.parent.parent.parent
PROCESSED_DIR = ROOT_DIR / "data" / "processed"
ARTIFACTS_DIR = ROOT_DIR / "ml" / "artifacts"


class CampaignAuditorService:
    def __init__(self) -> None:
        self.creators = pd.read_parquet(PROCESSED_DIR / "creators_profile.parquet")
        self.audit = pd.read_parquet(ARTIFACTS_DIR / "creator_audit_scores.parquet")
        self.merged = self.creators.merge(self.audit, on="creator_id", how="left")
        self.merged["auditor_risk_label"] = self.merged["auditor_risk_label"].fillna("INSUFFICIENT_EVIDENCE")
        self.merged["consistency_score"] = self.merged["consistency_score"].fillna(50).astype(int)
        self.merged["auditor_risk_signals"] = self.merged["auditor_risk_signals"].fillna("[]")
        self.audit_map = {row["creator_id"]: row for _, row in self.merged.iterrows()}

    def audit_creators(
        self,
        creator_ids: list[str] | None = None,
        niche_filter: str | None = None,
        limit: int = 30,
    ) -> dict[str, Any]:
        df = self.merged.copy()
        if creator_ids:
            df = df[df["creator_id"].isin(creator_ids)]
        if niche_filter:
            df = df[df["primary_niche"] == niche_filter]

        # Prioritize interesting signals & multi-post records for inspection
        risk_priority = {
            "HIGH_RISK_SIGNAL": 0,
            "ELEVATED_RISK_SIGNAL": 1,
            "INSUFFICIENT_EVIDENCE": 2,
            "LOW_RISK": 3,
        }
        df["prio"] = df["auditor_risk_label"].map(risk_priority).fillna(4)
        df = df.sort_values(["prio", "post_count", "median_views"], ascending=[True, False, False]).head(limit)

        records = []
        for _, r in df.iterrows():
            signals = json.loads(r["auditor_risk_signals"]) if isinstance(r["auditor_risk_signals"], str) else []
            records.append(
                {
                    "creator_id": r["creator_id"],
                    "display_label": r["display_label"],
                    "primary_niche": r["primary_niche"],
                    "region": r["region"],
                    "tier": r["tier"],
                    "post_count": int(r["post_count"]),
                    "median_views": int(r["median_views"]),
                    "median_engagement_rate_pct": round(float(r["median_eng_rate"]) * 100.0, 2),
                    "views_cv": round(float(r["views_cv"]), 2),
                    "max_to_median_ratio": round(float(r["max_to_median_ratio"]), 2),
                    "auditor_anomaly_score": round(float(r["auditor_anomaly_score"]), 4),
                    "auditor_risk_label": r["auditor_risk_label"],
                    "consistency_score": int(r["consistency_score"]),
                    "eng_rate_peer_z": round(float(r["eng_rate_peer_z"]), 2),
                    "comment_like_peer_z": round(float(r["comment_like_peer_z"]), 2),
                    "signals": signals,
                }
            )

        summary = self.merged["auditor_risk_label"].value_counts().to_dict()
        return {
            "disclaimer": "All flags are statistical risk signals derived from Isolation Forest and peer-normalized variance checks for campaign due diligence — not proof of creator fraud.",
            "summary_counts": {k: int(v) for k, v in summary.items()},
            "records": records,
        }
