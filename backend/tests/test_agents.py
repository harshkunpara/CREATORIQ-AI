"""Tests for NLU constraint parsing and specialist AI agent services."""

from __future__ import annotations

from backend.app.services.nlu import analyze_campaign_prompt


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
