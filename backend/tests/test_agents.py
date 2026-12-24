"""Tests for NLU constraint parsing, NL revision intent parsing, and specialist AI agents."""

from __future__ import annotations

from datetime import datetime, timezone

from backend.app.schemas import (
    CampaignPlan,
    CreatorRecommendationItem,
    ExtractedCampaignConstraints,
    BaselineComparisonSummary,
)
from backend.app.services.nlu import analyze_campaign_prompt, deterministic_parse_revision_instruction


def _dummy_plan() -> CampaignPlan:
    base = BaselineComparisonSummary(
        strategy_name="Test",
        selected_creators=1,
        total_spend_inr=300_000,
        expected_views=250_000,
        expected_authentic_engagements=15_000,
        risk_flagged_creators=0,
    )
    creator = CreatorRecommendationItem(
        creator_id="CR-IN-0001",
        display_label="Beauty Creator 1",
        region="IN",
        primary_category="Howto & Style",
        primary_niche="Skincare & Beauty",
        tier="Micro",
        post_count=12,
        estimated_followers=55_000,
        follower_source="view_calibrated_proxy",
        deliverables=1,
        unit_cost_inr=300_000,
        allocated_inr=300_000,
        budget_share_pct=30.0,
        cost_basis_note="Simulated Q2 2026 rate card",
        predicted_views_median=250_000,
        predicted_views_low80=140_000,
        predicted_views_high80=420_000,
        predicted_engagements_median=15_000,
        predicted_engagements_low80=8_400,
        predicted_engagements_high80=25_200,
        predicted_engagement_rate_pct=6.0,
        model_confidence_tier="Moderate",
        data_quality_tier="Rich History (10+ posts)",
        recommendation_strength="Primary Pick",
        niche_alignment_score=0.92,
        trend_momentum_label="Rising (+18% QoQ)",
        auditor_risk_label="LOW_RISK",
        auditor_consistency_score=86,
        auditor_risk_signals=["Consistent history"],
        selection_reasoning="Strong niche engagement ROI.",
        objective_contribution_note="100% of test portfolio",
        influencing_agents=["Trend Scout", "Influencer Intel"],
        top_feature_attributions=[],
        what_could_go_wrong=["Trending bias caveat"],
    )
    return CampaignPlan(
        campaign_id="CMP-TEST01",
        revision_number=1,
        status="draft",
        created_at=datetime.now(timezone.utc).isoformat(),
        constraints=ExtractedCampaignConstraints(
            campaign_title="Test Sunscreen Launch",
            product_category="Skincare & Beauty",
            target_audience="Ages 18-25",
            age_group="18-25",
            region_focus="India",
            budget_inr=1_000_000,
            budget_explicitly_provided=True,
            objective_type="reach",
            relevant_niches=["College & Youth Lifestyle", "Skincare & Beauty"],
            extracted_keywords=["sunscreen", "college"],
            desired_creator_tiers=["Micro"],
            llm_mode="deterministic_fallback",
        ),
        agent_traces=[],
        selected_creators=[creator],
        rejected_alternatives=[],
        conflict_resolutions=[],
        total_budget_inr=1_000_000,
        total_allocated_inr=300_000,
        remaining_budget_inr=700_000,
        budget_utilization_pct=30.0,
        max_single_creator_share_pct=30.0,
        expected_views_median=250_000,
        expected_views_low80=140_000,
        expected_views_high80=420_000,
        expected_engagements_median=15_000,
        expected_engagements_low80=8_400,
        expected_engagements_high80=25_200,
        avg_authentic_consistency_score=86.0,
        vs_most_followed_baseline=base,
        creatoriq_portfolio_summary=base,
        authentic_engagement_lift_vs_most_followed_pct=25.0,
        executive_summary="Summary",
        optimization_tradeoffs=["Cap 35%"],
        commercial_pricing_disclaimer="Simulated fees",
    )


def test_nlu_parses_sunscreen_indian_budget() -> None:
    res = analyze_campaign_prompt(
        "We are launching a sunscreen brand for college students. Our target audience is 18–25 years old. "
        "We have a marketing budget of ₹10,00,000 and want maximum authentic engagement."
    )
    assert res.budget_inr == 1_000_000
    assert res.budget_explicitly_provided is True
    assert res.objective_type == "engagement"
    assert res.age_group == "18-25"
    assert "Skincare & Beauty" in res.relevant_niches
    assert res.clarification_needed is False


def test_nlu_parses_lakh_notation_and_reach_objective() -> None:
    res = analyze_campaign_prompt("Launch awareness campaign for a student tech gadget with 6 lakh budget for maximum reach.")
    assert res.budget_inr == 600_000
    assert res.objective_type == "reach"
    assert "Tech & Gadgets" in res.relevant_niches


def test_nl_revision_parser_covers_all_manager_instructions() -> None:
    plan = _dummy_plan()

    r1 = deterministic_parse_revision_instruction("Reduce the campaign budget to ₹6,00,000.", plan)
    assert r1["action_type"] == "recalculate"
    assert r1["new_budget_inr"] == 600_000

    r2 = deterministic_parse_revision_instruction("Show what happens if the budget is reduced by 20%.", plan)
    assert r2["action_type"] == "recalculate"
    assert r2["new_budget_inr"] == 800_000

    r3 = deterministic_parse_revision_instruction("Allocate more budget to skincare creators.", plan)
    assert r3["action_type"] == "recalculate"
    assert "Skincare & Beauty" in r3["priority_niches"]

    r4 = deterministic_parse_revision_instruction("Prioritize engagement instead of reach.", plan)
    assert r4["action_type"] == "recalculate"
    assert r4["objective_type"] == "engagement"

    r5 = deterministic_parse_revision_instruction("Explain why CR-IN-0001 was selected.", plan)
    assert r5["action_type"] == "explain"
    assert r5["explain_creator_id"] == "CR-IN-0001"

    r6 = deterministic_parse_revision_instruction("Replace CR-IN-0001 with a better alternative.", plan)
    assert r6["action_type"] == "recalculate"
    assert r6["exclude_creator_ids"] == ["CR-IN-0001"]

    r7 = deterministic_parse_revision_instruction("Remove a creator", plan)
    assert r7["action_type"] == "clarification_needed"
    assert r7["clarification_needed"] is True
