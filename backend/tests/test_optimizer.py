"""Tests for constrained budget optimizer and recalculation invariants."""

from __future__ import annotations

import pandas as pd
from backend.app.services.budget_optimizer import optimize_campaign_budget


def _mock_candidates() -> pd.DataFrame:
    return pd.DataFrame(
        [
            {
                "creator_id": f"CR-IN-{i:04d}",
                "display_label": f"Beauty Creator {i}",
                "region": "IN",
                "primary_category": "Howto & Style",
                "primary_niche": "Skincare & Beauty",
                "tier": "Micro" if i < 6 else "Macro",
                "post_count": 10,
                "estimated_followers": 50_000 if i < 6 else 900_000,
                "follower_source": "view_calibrated_proxy",
                "estimated_cost_inr": 150_000 if i < 6 else 850_000,
                "cost_basis_note": "Simulated INR benchmark",
                "pred_views_median": 200_000 if i < 6 else 450_000,
                "pred_views_low80": 120_000,
                "pred_views_high80": 320_000 if i < 6 else 700_000,
                "pred_eng_median": 14_000 if i < 6 else 16_000,
                "pred_eng_low80": 8_000,
                "pred_eng_high80": 22_000,
                "pred_eng_rate_pct": 7.0 if i < 6 else 3.5,
                "auditor_risk_label": "HIGH_RISK_SIGNAL" if i == 0 else "LOW_RISK",
                "consistency_score": 85,
                "niche_alignment_score": 0.9,
                "trend_multiplier": 1.1,
                "views_cv": 0.4,
            }
            for i in range(8)
        ]
    )


def test_budget_never_overflows_and_excludes_high_risk() -> None:
    df = _mock_candidates()
    for budget in (1_000_000, 600_000, 320_000):
        res = optimize_campaign_budget(df, budget_inr=budget, max_creator_share_pct=35.0, risk_tolerance="moderate")
        assert res["total_allocated_inr"] <= budget
        assert res["remaining_budget_inr"] >= 0
        selected_ids = {x["creator_id"] for x in res["selected"]}
        assert "CR-IN-0000" not in selected_ids  # HIGH_RISK_SIGNAL excluded


def test_concentration_cap_and_manual_overrides() -> None:
    df = _mock_candidates()
    res = optimize_campaign_budget(
        df,
        budget_inr=1_000_000,
        max_creator_share_pct=35.0,
        excluded_creator_ids=["CR-IN-0001"],
    )
    selected_ids = {x["creator_id"] for x in res["selected"]}
    assert "CR-IN-0001" not in selected_ids
    for item in res["selected"]:
        assert item["allocated_inr"] <= 350_000
