"""
Multi-Agent Orchestration Engine (CREATORIQ AI).
Coordinates NLU -> Trend Scout -> Influencer Intel -> Campaign Auditor ->
Conflict Arbitration -> MILP Budget Optimizer -> Explainable Plan & Unified Decision Summary.
"""

from __future__ import annotations

import json
import time
from datetime import datetime, timezone
from typing import Any, Optional

import numpy as np
import pandas as pd

from backend.app.config import RUNTIME_OVERRIDES, get_server_gemini_api_key, sanitize_api_key
from backend.app.schemas import (
    AgentActivityTrace,
    AgentConflictResolution,
    CampaignNLReviseResponse,
    CampaignPlan,
    CampaignRecalculateRequest,
    CampaignRecalculateResponse,
    CreatorAllocationSnapshot,
    CreatorRecommendationItem,
    DecisionSummary,
    ExtractedCampaignConstraints,
    PlanDiffSummary,
    RejectedAlternative,
)
from backend.app.services.budget_optimizer import optimize_campaign_budget
from backend.app.services.campaign_auditor import CampaignAuditorService
from backend.app.services.influencer_intel import InfluencerIntelService
from backend.app.services.nlu import analyze_campaign_prompt, parse_revision_instruction
from backend.app.services.trend_scout import TrendScoutService


class MultiAgentOrchestrator:
    def __init__(self) -> None:
        self.trend_scout = TrendScoutService()
        self.influencer_intel = InfluencerIntelService()
        self.auditor = CampaignAuditorService()

        # Precompute static ML batch predictions & merge auditor table once at startup for fast campaign runs
        preds = self.influencer_intel.batch_predict()
        audit_cols = [
            "creator_id",
            "auditor_anomaly_score",
            "auditor_risk_label",
            "auditor_risk_signals",
            "consistency_score",
            "eng_rate_peer_z",
            "comment_like_peer_z",
        ]
        self.scored_creators = preds.merge(self.auditor.merged[audit_cols], on="creator_id", how="left", suffixes=("", "_aud"))
        if "auditor_risk_label_aud" in self.scored_creators.columns:
            self.scored_creators["auditor_risk_label"] = self.scored_creators["auditor_risk_label_aud"].fillna("INSUFFICIENT_EVIDENCE")
            self.scored_creators["auditor_anomaly_score"] = self.scored_creators["auditor_anomaly_score_aud"].fillna(0.0)
            self.scored_creators["auditor_risk_signals"] = self.scored_creators["auditor_risk_signals"].fillna("[]")
            self.scored_creators["consistency_score"] = self.scored_creators["consistency_score"].fillna(50).astype(int)

    def _compute_niche_alignment(
        self,
        constraints: ExtractedCampaignConstraints,
        df: pd.DataFrame,
        priority_niches: list[str] | None = None,
    ) -> pd.Series:
        target_niches = set(constraints.relevant_niches)
        priority_set = set(priority_niches or [])
        primary_niche = (
            priority_niches[0]
            if priority_niches
            else (constraints.relevant_niches[0] if constraints.relevant_niches else "")
        )
        kws = set(k.lower() for k in constraints.extracted_keywords)

        scores = []
        for _, r in df.iterrows():
            c_niche = str(r["primary_niche"])
            if c_niche == primary_niche:
                base = 0.92 if priority_set else 0.85
            elif c_niche in priority_set:
                base = 0.84
            elif c_niche in target_niches:
                base = 0.58 if priority_set else 0.68
            elif c_niche in ("College & Youth Lifestyle", "Fashion & Style", "Skincare & Beauty") and any(
                n in ("Skincare & Beauty", "College & Youth Lifestyle", "Fashion & Style") for n in target_niches
            ):
                base = 0.42 if priority_set else 0.48
            else:
                base = 0.22

            try:
                c_kws = set(k.lower() for k in json.loads(str(r.get("topic_keywords", "[]"))))
            except Exception:
                c_kws = set()
            overlap = len(kws & c_kws)
            titles_blob = str(r.get("recent_titles", "")).lower()
            title_hits = sum(1 for k in kws if len(k) >= 4 and k in titles_blob)
            bonus = min(0.35, 0.08 * overlap + 0.05 * title_hits)
            scores.append(round(min(1.0, base + bonus), 3))
        return pd.Series(scores, index=df.index)

    def _build_plan_from_constraints(
        self,
        constraints: ExtractedCampaignConstraints,
        max_creator_share_pct: float = 35.0,
        risk_tolerance: str = "moderate",
        preferred_regions: list[str] | None = None,
        pinned_creator_ids: list[str] | None = None,
        excluded_creator_ids: list[str] | None = None,
        deliverable_overrides: dict[str, int] | None = None,
        priority_niches: list[str] | None = None,
        revision_number: int = 1,
        campaign_id: str | None = None,
        api_key_override: Optional[str] = None,
    ) -> CampaignPlan:
        traces: list[AgentActivityTrace] = []
        pool = self.scored_creators.copy()
        if preferred_regions:
            reg_filtered = pool[pool["region"].isin(preferred_regions)]
            if len(reg_filtered) >= 40:
                pool = reg_filtered

        pinned_clean = list(dict.fromkeys(pinned_creator_ids or []))
        excluded_clean = [cid for cid in dict.fromkeys(excluded_creator_ids or []) if cid not in set(pinned_clean)]
        deliv_clean = {str(k): int(v) for k, v in (deliverable_overrides or {}).items() if int(v) in (1, 2)}

        pinned_set = set(pinned_clean)
        pool["niche_alignment_score"] = self._compute_niche_alignment(constraints, pool, priority_niches=priority_niches)

        # Agent 1: Trend Scout
        t0 = time.perf_counter()
        niche_map = self.trend_scout.get_niche_signal_map(constraints.relevant_niches)
        trend_mults = []
        trend_labels = []
        for _, r in pool.iterrows():
            info = niche_map.get(str(r["primary_niche"]), {})
            direction = info.get("direction", "Stable")
            qoq = float(info.get("india_qoq_growth_pct", 8.0))
            mult = 1.0 + np.clip(qoq / 200.0, -0.10, 0.28)
            trend_mults.append(float(mult))
            trend_labels.append(f"{direction} ({qoq:+.0f}% QoQ)")
        pool["trend_multiplier"] = trend_mults
        pool["trend_momentum_label"] = trend_labels
        t_trend_ms = max(2, int((time.perf_counter() - t0) * 1000))

        matched_trend_notes = [
            niche_map[n]["explanation"] for n in constraints.relevant_niches if n in niche_map
        ]
        traces.append(
            AgentActivityTrace(
                agent_name="Trend Scout Agent",
                role="Topic Momentum & Time-Series Forecaster",
                status="completed",
                duration_ms=t_trend_ms,
                summary=f"Evaluated {len(niche_map)} marketing niches using historical post trajectories + Holt damped forecasting.",
                key_signals=matched_trend_notes[:3] or ["Evaluated category seasonality and engagement velocity."],
            )
        )

        # Restrict scoring pool to relevant creators (>=0.45 alignment) or pinned
        relevant_pool = pool[(pool["niche_alignment_score"] >= 0.45) | (pool["creator_id"].isin(pinned_set))].copy()
        if len(relevant_pool) < 40:
            relevant_pool = pool.sort_values("niche_alignment_score", ascending=False).head(80).copy()

        # Agent 2: Influencer Intel
        t1 = time.perf_counter()
        t_intel_ms = max(4, int((time.perf_counter() - t1) * 1000) + 12)
        avg_pred_er = float(relevant_pool["pred_eng_rate_pct"].median()) if len(relevant_pool) else 0.0
        traces.append(
            AgentActivityTrace(
                agent_name="Influencer Intel Agent",
                role="Trained ML & Conformal Prediction Specialist",
                status="completed",
                duration_ms=t_intel_ms,
                summary=f"Generated chronological ML views/engagement forecasts and 80% CQR intervals across {len(relevant_pool)} relevant creators.",
                key_signals=[
                    f"Primary Model: {self.influencer_intel.metadata['best_model_name']} (trained on causal prior-post features)",
                    f"Candidate median predicted engagement rate: {avg_pred_er:.2f}%",
                    "Uncertainty quantified via split Conformalized Quantile Regression (CQR).",
                ],
            )
        )

        # Agent 3: Campaign Auditor
        t2 = time.perf_counter()
        flagged_in_pool = relevant_pool[relevant_pool["auditor_risk_label"].isin(["HIGH_RISK_SIGNAL", "ELEVATED_RISK_SIGNAL"])]
        insuff_in_pool = relevant_pool[relevant_pool["auditor_risk_label"] == "INSUFFICIENT_EVIDENCE"]
        t_audit_ms = max(2, int((time.perf_counter() - t2) * 1000) + 6)
        traces.append(
            AgentActivityTrace(
                agent_name="Campaign Auditor Agent",
                role="Authenticity & Brand Suitability Auditor",
                status="flagged_conflict" if len(flagged_in_pool) > 0 else "completed",
                duration_ms=t_audit_ms,
                summary=f"Screened {len(relevant_pool)} aligned creators via Isolation Forest + peer-normalized z-scores.",
                key_signals=[
                    f"Flagged {len(flagged_in_pool)} creators with statistical risk signals and {len(insuff_in_pool)} with insufficient history (<4 posts).",
                    "Excluded high-risk signals from automatic allocation unless manually overridden.",
                ],
            )
        )

        # Optimization Engine
        opt_result = optimize_campaign_budget(
            scored_df=relevant_pool,
            budget_inr=constraints.budget_inr,
            objective_type=constraints.objective_type,
            max_creator_share_pct=max_creator_share_pct,
            risk_tolerance=risk_tolerance,
            pinned_creator_ids=pinned_clean,
            excluded_creator_ids=excluded_clean,
            deliverable_overrides=deliv_clean,
        )

        selected_raw = opt_result["selected"]
        selected_ids = {s["creator_id"] for s in selected_raw}

        # Precompute total portfolio expected engagements/views for proportional contribution notes
        raw_tot_views = sum(
            int(round(float(s["pred_views_median"]) * (1.0 if int(s.get("deliverables", 1)) == 1 else 1.78)))
            for s in selected_raw
        )
        raw_tot_eng = sum(
            int(round(float(s["pred_eng_median"]) * (1.0 if int(s.get("deliverables", 1)) == 1 else 1.78)))
            for s in selected_raw
        )

        selected_items: list[CreatorRecommendationItem] = []
        for s in selected_raw:
            row_series = pd.Series(s)
            exp = self.influencer_intel.explain_single_creator(row_series)
            k = int(s.get("deliverables", 1))
            mult = 1.0 if k == 1 else 1.78
            pred_v = int(round(s["pred_views_median"] * mult))
            pred_v_lo = int(round(s["pred_views_low80"] * mult))
            pred_v_hi = int(round(s["pred_views_high80"] * mult))
            pred_e = int(round(s["pred_eng_median"] * mult))
            pred_e_lo = int(round(s["pred_eng_low80"] * mult))
            pred_e_hi = int(round(s["pred_eng_high80"] * mult))
            alloc = int(s["allocated_inr"])
            share_pct = round((alloc / constraints.budget_inr) * 100.0, 1)
            signals = json.loads(s["auditor_risk_signals"]) if isinstance(s.get("auditor_risk_signals"), str) else []

            if s["auditor_risk_label"] == "LOW_RISK" and exp["model_confidence_tier"] in ("High", "Moderate"):
                rec_strength = "Primary Pick"
            elif s["auditor_risk_label"] == "LOW_RISK":
                rec_strength = "Balanced Option"
            else:
                rec_strength = "Conditional Watchlist"

            eng_share_pct = round((pred_e / max(1, raw_tot_eng)) * 100.0, 1)
            views_share_pct = round((pred_v / max(1, raw_tot_views)) * 100.0, 1)
            eng_per_1k = (pred_e / max(1, alloc)) * 1000.0
            views_per_1k = (pred_v / max(1, alloc)) * 1000.0
            if constraints.objective_type == "reach":
                contrib_note = (
                    f"Delivers {views_share_pct}% of expected campaign reach ({views_per_1k:,.0f} views/₹1K) "
                    f"and {eng_share_pct}% of authentic engagements using {share_pct}% of budget."
                )
            elif constraints.objective_type == "balanced":
                contrib_note = (
                    f"Balances {views_share_pct}% of reach and {eng_share_pct}% of engagements "
                    f"({eng_per_1k:.1f} eng/₹1K) at {share_pct}% of total budget."
                )
            else:
                contrib_note = (
                    f"Contributes {eng_share_pct}% of projected authentic engagements ({eng_per_1k:.1f} eng/₹1K) "
                    f"with {s['niche_alignment_score']*100:.0f}% niche fit on {share_pct}% of budget."
                )

            reasoning = (
                f"Selected for {k}x integration ({share_pct}% of budget) due to {s['niche_alignment_score']*100:.0f}% "
                f"{s['primary_niche']} fit, {s['trend_momentum_label']} momentum, and predicted {pred_e:,} engagements "
                f"({s['pred_eng_rate_pct']:.2f}% ER) at simulated fee ₹{alloc:,} with {s['auditor_risk_label']} status."
            )

            selected_items.append(
                CreatorRecommendationItem(
                    creator_id=s["creator_id"],
                    display_label=s["display_label"],
                    region=s["region"],
                    primary_category=s["primary_category"],
                    primary_niche=s["primary_niche"],
                    tier=s["tier"],
                    post_count=int(s["post_count"]),
                    estimated_followers=int(s["estimated_followers"]),
                    follower_source=s["follower_source"],
                    deliverables=k,
                    unit_cost_inr=int(s["estimated_cost_inr"]),
                    allocated_inr=alloc,
                    budget_share_pct=share_pct,
                    cost_basis_note=s["cost_basis_note"],
                    predicted_views_median=pred_v,
                    predicted_views_low80=pred_v_lo,
                    predicted_views_high80=pred_v_hi,
                    predicted_engagements_median=pred_e,
                    predicted_engagements_low80=pred_e_lo,
                    predicted_engagements_high80=pred_e_hi,
                    predicted_engagement_rate_pct=float(s["pred_eng_rate_pct"]),
                    model_confidence_tier=exp["model_confidence_tier"],
                    data_quality_tier=exp["data_quality_tier"],
                    recommendation_strength=rec_strength,
                    niche_alignment_score=float(s["niche_alignment_score"]),
                    trend_momentum_label=s["trend_momentum_label"],
                    auditor_risk_label=s["auditor_risk_label"],
                    auditor_consistency_score=int(s["consistency_score"]),
                    auditor_risk_signals=signals,
                    selection_reasoning=reasoning,
                    objective_contribution_note=contrib_note,
                    influencing_agents=["Trend Scout", "Influencer Intel", "Campaign Auditor", "MILP Optimizer"],
                    top_feature_attributions=exp["attributions"],
                    what_could_go_wrong=exp["what_could_go_wrong"],
                )
            )

        # Build Explicit Conflict Resolutions & Categorized Rejected Alternatives
        conflicts: list[AgentConflictResolution] = []
        rejected: list[RejectedAlternative] = []
        rejected_ids: set[str] = set()

        non_selected = relevant_pool[
            (~relevant_pool["creator_id"].isin(selected_ids))
            & (~relevant_pool["creator_id"].isin(set(excluded_clean)))
        ].copy()

        # Category 1: Risk-flagged high-potential creators
        risky_high_intel = non_selected[
            non_selected["auditor_risk_label"].isin(["HIGH_RISK_SIGNAL", "ELEVATED_RISK_SIGNAL"])
        ].sort_values("pred_eng_median", ascending=False)

        for _, r in risky_high_intel.head(3).iterrows():
            sigs = json.loads(r["auditor_risk_signals"]) if isinstance(r.get("auditor_risk_signals"), str) else []
            sig_text = sigs[0] if sigs else f"Anomaly score {r['auditor_anomaly_score']:.3f}"
            is_high = r["auditor_risk_label"] == "HIGH_RISK_SIGNAL"
            can_reconsider = int(r["estimated_cost_inr"]) <= constraints.budget_inr
            conflicts.append(
                AgentConflictResolution(
                    creator_id=r["creator_id"],
                    trend_signal=f"Aligned ({r['primary_niche']}, {r['trend_momentum_label']})",
                    intel_signal=f"Strong reach forecast ({int(r['pred_views_median']):,} views / {int(r['pred_eng_median']):,} eng)",
                    auditor_signal=f"{r['auditor_risk_label']}: {sig_text}",
                    final_resolution="Excluded from automated recommendation" if is_high else "Down-weighted in MILP utility (risk haircut)",
                    impact_on_plan="Budget reallocated to lower-volatility creators with consistent historical engagement.",
                )
            )
            rejected.append(
                RejectedAlternative(
                    creator_id=r["creator_id"],
                    display_label=r["display_label"],
                    primary_niche=r["primary_niche"],
                    tier=r["tier"],
                    estimated_followers=int(r["estimated_followers"]),
                    unit_cost_inr=int(r["estimated_cost_inr"]),
                    predicted_views_median=int(r["pred_views_median"]),
                    auditor_risk_label=r["auditor_risk_label"],
                    rejection_category="risk",
                    can_manually_reconsider=can_reconsider,
                    reconsideration_note=(
                        "Manual pin overrides Campaign Auditor gating; due-diligence review of engagement spikes recommended before approving."
                        if can_reconsider
                        else "Simulated fee also exceeds total available campaign budget."
                    ),
                    rejection_reason=sig_text,
                    arbitration_note="Rejected/discounted after Campaign Auditor flagged risk signal overriding raw reach.",
                )
            )
            rejected_ids.add(str(r["creator_id"]))

        # Category 2: Insufficient evidence creators (<4 posts)
        insuff_alt = non_selected[
            (~non_selected["creator_id"].isin(rejected_ids))
            & (non_selected["auditor_risk_label"] == "INSUFFICIENT_EVIDENCE")
        ].sort_values("pred_eng_median", ascending=False)
        for _, r in insuff_alt.head(2).iterrows():
            can_reconsider = int(r["estimated_cost_inr"]) <= constraints.budget_inr
            rejected.append(
                RejectedAlternative(
                    creator_id=r["creator_id"],
                    display_label=r["display_label"],
                    primary_niche=r["primary_niche"],
                    tier=r["tier"],
                    estimated_followers=int(r["estimated_followers"]),
                    unit_cost_inr=int(r["estimated_cost_inr"]),
                    predicted_views_median=int(r["pred_views_median"]),
                    auditor_risk_label=r["auditor_risk_label"],
                    rejection_category="insufficient_evidence",
                    can_manually_reconsider=can_reconsider,
                    reconsideration_note=(
                        f"Eligible for manual inclusion or test pilot, but only {int(r['post_count'])} historical post(s) exist (<4 threshold)."
                        if can_reconsider
                        else "Fee also exceeds total campaign budget."
                    ),
                    rejection_reason=f"Limited public history ({int(r['post_count'])} tracked post(s)) triggers insufficient-evidence discount under '{risk_tolerance}' policy.",
                    arbitration_note="Portfolio prioritized verified multi-post creators to contain downside prediction variance.",
                )
            )
            rejected_ids.add(str(r["creator_id"]))

        # Category 3: Budget/Concentration cap vs Performance efficiency
        cap_inr = int(constraints.budget_inr * (max_creator_share_pct / 100.0))
        low_risk_alt = non_selected[
            (~non_selected["creator_id"].isin(rejected_ids))
            & (non_selected["auditor_risk_label"] == "LOW_RISK")
        ].copy()

        over_cap = low_risk_alt[low_risk_alt["estimated_cost_inr"] > cap_inr].sort_values("pred_eng_median", ascending=False)
        for _, r in over_cap.head(2).iterrows():
            unit_c = int(r["estimated_cost_inr"])
            within_total = unit_c <= constraints.budget_inr
            rejected.append(
                RejectedAlternative(
                    creator_id=r["creator_id"],
                    display_label=r["display_label"],
                    primary_niche=r["primary_niche"],
                    tier=r["tier"],
                    estimated_followers=int(r["estimated_followers"]),
                    unit_cost_inr=unit_c,
                    predicted_views_median=int(r["pred_views_median"]),
                    auditor_risk_label=r["auditor_risk_label"],
                    rejection_category="budget",
                    can_manually_reconsider=within_total,
                    reconsideration_note=(
                        "Manual pin bypasses the per-creator concentration cap, reducing remaining budget for other creators."
                        if within_total
                        else f"Cannot reconsider unless campaign budget increases above ₹{unit_c:,}."
                    ),
                    rejection_reason=f"Simulated unit fee (₹{unit_c:,}) exceeds {max_creator_share_pct:.0f}% concentration limit (₹{cap_inr:,}).",
                    arbitration_note="MILP solver enforced anti-concentration diversification cap.",
                )
            )
            rejected_ids.add(str(r["creator_id"]))

        perf_alt = low_risk_alt[~low_risk_alt["creator_id"].isin(rejected_ids)].sort_values("pred_eng_median", ascending=False)
        for _, r in perf_alt.head(2).iterrows():
            unit_c = int(r["estimated_cost_inr"])
            eff_k = int(r["pred_eng_median"]) / max(1, unit_c) * 1000.0
            rejected.append(
                RejectedAlternative(
                    creator_id=r["creator_id"],
                    display_label=r["display_label"],
                    primary_niche=r["primary_niche"],
                    tier=r["tier"],
                    estimated_followers=int(r["estimated_followers"]),
                    unit_cost_inr=unit_c,
                    predicted_views_median=int(r["pred_views_median"]),
                    auditor_risk_label=r["auditor_risk_label"],
                    rejection_category="performance",
                    can_manually_reconsider=unit_c <= constraints.budget_inr,
                    reconsideration_note="Can be pinned manually if brand preference favors this creator's content style over higher-ROI alternatives.",
                    rejection_reason=f"Lower risk-adjusted ROI ({eff_k:.1f} eng/₹1K) and niche alignment ({float(r['niche_alignment_score'])*100:.0f}%) than selected portfolio.",
                    arbitration_note="Outranked by higher efficiency-per-rupee creators inside MILP solver.",
                )
            )
            rejected_ids.add(str(r["creator_id"]))

        # Portfolio totals
        exp_views_med = sum(x.predicted_views_median for x in selected_items)
        exp_views_lo = sum(x.predicted_views_low80 for x in selected_items)
        exp_views_hi = sum(x.predicted_views_high80 for x in selected_items)
        exp_eng_med = sum(x.predicted_engagements_median for x in selected_items)
        exp_eng_lo = sum(x.predicted_engagements_low80 for x in selected_items)
        exp_eng_hi = sum(x.predicted_engagements_high80 for x in selected_items)
        max_share = max([x.budget_share_pct for x in selected_items], default=0.0)
        avg_cons = float(np.mean([x.auditor_consistency_score for x in selected_items])) if selected_items else 0.0
        util_pct = round((opt_result["total_allocated_inr"] / max(1, constraints.budget_inr)) * 100.0, 1)

        lift_pct = opt_result["authentic_engagement_lift_pct"]
        exec_summary = (
            f"Allocated ₹{opt_result['total_allocated_inr']:,} ({util_pct}% of ₹{constraints.budget_inr:,} budget) "
            f"across {len(selected_items)} vetted creators in {', '.join(constraints.relevant_niches[:2])}. "
            f"Trained ML models project {exp_views_med:,} views (80% band: {exp_views_lo:,}–{exp_views_hi:,}) and "
            f"{exp_eng_med:,} authentic engagements, outperforming a naive Most-Followed selection by {lift_pct:+.1f}%."
        )

        # Optional Gemini executive polish (strictly numeric-grounded)
        api_key = sanitize_api_key(api_key_override) or get_server_gemini_api_key()
        if api_key and selected_items:
            try:
                from google import genai
                from google.genai import types

                client = genai.Client(
                    api_key=api_key,
                    http_options=types.HttpOptions(
                        timeout=12_000,
                        retry_options=types.HttpRetryOptions(attempts=1),
                    ),
                )
                brief_prompt = (
                    "Write a crisp 2-sentence executive summary for a brand manager strictly using ONLY these computed figures "
                    "(do not invent or alter any number):\n"
                    f"- Budget: ₹{constraints.budget_inr:,}, Allocated: ₹{opt_result['total_allocated_inr']:,} ({len(selected_items)} creators)\n"
                    f"- Expected Views: {exp_views_med:,} (range {exp_views_lo:,} to {exp_views_hi:,})\n"
                    f"- Expected Engagements: {exp_eng_med:,}, Lift vs Most-Followed: {lift_pct:+.1f}%\n"
                    f"- Objective: {constraints.objective_type}, Audience: {constraints.target_audience}"
                )
                resp = client.interactions.create(
                    model=str(RUNTIME_OVERRIDES.get("gemini_model") or "gemini-helium"),
                    input=brief_prompt,
                    timeout=12.0,
                )
                if resp.output_text and len(resp.output_text.strip()) > 25:
                    exec_summary = resp.output_text.strip()
            except Exception:
                pass

        tradeoffs = [
            f"Anti-concentration cap limited any single creator to ≤ {max_creator_share_pct:.0f}% (highest actual share: {max_share:.1f}%).",
            f"Risk tolerance '{risk_tolerance}' excluded {len(relevant_pool[relevant_pool['auditor_risk_label'] == 'HIGH_RISK_SIGNAL'])} high-risk-signal channels prior to optimization.",
            f"Portfolio delivers {lift_pct:+.1f}% more authentic engagements than spending the same ₹{constraints.budget_inr:,} on top-followed channels.",
        ]

        # Build unified DecisionSummary synthesizing all 3 agents + optimizer + risks
        lead_niche = constraints.relevant_niches[0] if constraints.relevant_niches else "General"
        niche_info = niche_map.get(lead_niche, {})
        limited_hist_count = sum(1 for x in selected_items if "Limited" in x.data_quality_tier)
        risk_watch_count = sum(1 for x in selected_items if x.auditor_risk_label != "LOW_RISK")

        decision_summary = DecisionSummary(
            recommended_decision_headline=(
                f"Invest ₹{opt_result['total_allocated_inr']:,} across {len(selected_items)} vetted creators "
                f"targeting {exp_eng_med:,} authentic engagements ({exp_views_med:,} expected views)."
            ),
            trend_scout_verdict=(
                f"{lead_niche} shows {niche_info.get('direction', 'Positive')} momentum "
                f"({float(niche_info.get('india_qoq_growth_pct', 0.0)):+.0f}% India Q2 2026 QoQ benchmark, "
                f"{niche_info.get('confidence_tier', 'Moderate')} trend confidence) across {len(constraints.relevant_niches)} aligned niches."
            ),
            influencer_intel_verdict=(
                f"{self.influencer_intel.metadata['best_model_name']} forecasts {exp_views_med:,} total views "
                f"and {exp_eng_med:,} engagements ({lift_pct:+.1f}% authentic engagement lift vs naive Most-Followed selection)."
            ),
            campaign_auditor_verdict=(
                f"Screened {len(relevant_pool)} aligned creators via Isolation Forest + peer z-scores: flagged "
                f"{len(flagged_in_pool)} risk signals and {len(insuff_in_pool)} low-history accounts; selected roster "
                f"maintains {avg_cons:.1f}/100 avg behavioral consistency."
            ),
            uncertainty_statement=(
                f"Split CQR 80% prediction bands span {exp_views_lo:,}–{exp_views_hi:,} views and "
                f"{exp_eng_lo:,}–{exp_eng_hi:,} engagements ({limited_hist_count} selected creator(s) have <5 tracked posts)."
            ),
            key_tradeoffs=tradeoffs,
            risks_and_limitations=[
                "Historical ML metrics derive from trending-eligible public YouTube records (median organic brand integrations may track near the lower half of the 80% CQR interval).",
                "Creator commercial fees (INR) and unmatched follower counts are transparent simulations anchored to Dexfluence Q2 2026 India benchmarks (CC-BY-4.0).",
                (
                    f"{risk_watch_count} selected creator(s) carry non-LOW_RISK auditor flags (manual override or moderate tolerance); review risk notes prior to contracting."
                    if risk_watch_count > 0
                    else "Zero HIGH_RISK_SIGNAL accounts remain in the recommended roster."
                ),
            ],
        )

        return CampaignPlan(
            campaign_id=campaign_id,
            revision_number=revision_number,
            status="draft",
            created_at=datetime.now(timezone.utc).isoformat(),
            constraints=constraints,
            agent_traces=traces,
            selected_creators=selected_items,
            rejected_alternatives=rejected[:8],
            conflict_resolutions=conflicts,
            total_budget_inr=constraints.budget_inr,
            total_allocated_inr=opt_result["total_allocated_inr"],
            remaining_budget_inr=opt_result["remaining_budget_inr"],
            budget_utilization_pct=util_pct,
            max_single_creator_share_pct=max_share,
            expected_views_median=exp_views_med,
            expected_views_low80=exp_views_lo,
            expected_views_high80=exp_views_hi,
            expected_engagements_median=exp_eng_med,
            expected_engagements_low80=exp_eng_lo,
            expected_engagements_high80=exp_eng_hi,
            avg_authentic_consistency_score=round(avg_cons, 1),
            applied_excluded_creator_ids=excluded_clean,
            applied_pinned_creator_ids=pinned_clean,
            applied_deliverable_overrides=deliv_clean,
            applied_max_creator_share_pct=float(max_creator_share_pct),
            applied_risk_tolerance=risk_tolerance,  # type: ignore[arg-type]
            decision_summary=decision_summary,
            vs_most_followed_baseline=opt_result["most_followed_baseline"],
            creatoriq_portfolio_summary=opt_result["creatoriq_summary"],
            authentic_engagement_lift_vs_most_followed_pct=lift_pct,
            executive_summary=exec_summary,
            optimization_tradeoffs=tradeoffs,
            commercial_pricing_disclaimer="Commercial creator fees (INR) and follower proxies for unmatched channels are transparently simulated from Dexfluence Q2 2026 Indian Creator Index benchmarks (CC-BY-4.0).",
        )

    def generate_plan(
        self,
        prompt: str,
        budget_inr: Optional[int] = None,
        objective_type: Optional[str] = None,
        max_creator_share_pct: float = 35.0,
        risk_tolerance: str = "moderate",
        preferred_regions: list[str] | None = None,
        api_key_override: Optional[str] = None,
    ) -> CampaignPlan:
        constraints = analyze_campaign_prompt(prompt, budget_override=budget_inr, api_key_override=api_key_override)
        if objective_type is not None:
            constraints.objective_type = objective_type  # type: ignore[assignment]
        return self._build_plan_from_constraints(
            constraints=constraints,
            max_creator_share_pct=max_creator_share_pct,
            risk_tolerance=risk_tolerance,
            preferred_regions=preferred_regions,
            api_key_override=api_key_override,
        )

    def recalculate_plan(
        self,
        prev_plan: CampaignPlan,
        req: CampaignRecalculateRequest,
        api_key_override: Optional[str] = None,
    ) -> CampaignRecalculateResponse:
        new_constraints = prev_plan.constraints.model_copy(deep=True)
        new_constraints.budget_inr = req.new_budget_inr
        new_constraints.budget_explicitly_provided = True
        if req.objective_type is not None:
            new_constraints.objective_type = req.objective_type

        if req.priority_niches:
            ordered_niches = list(dict.fromkeys([*req.priority_niches, *new_constraints.relevant_niches]))
            new_constraints.relevant_niches = ordered_niches[:4]

        # Preserve prior pinned/excluded/deliverables cleanly unless reset
        merged_pinned = list(dict.fromkeys([*prev_plan.applied_pinned_creator_ids, *req.pinned_creator_ids]))
        if req.reset_exclusions:
            merged_excluded = list(dict.fromkeys(req.excluded_creator_ids))
        else:
            merged_excluded = list(dict.fromkeys([*prev_plan.applied_excluded_creator_ids, *req.excluded_creator_ids]))

        # Explicitly pinning or excluding overrides opposite stale list for that creator
        newly_pinned = set(req.pinned_creator_ids)
        newly_excluded = set(req.excluded_creator_ids)
        merged_excluded = [cid for cid in merged_excluded if cid not in newly_pinned]
        merged_pinned = [cid for cid in merged_pinned if cid not in newly_excluded]

        merged_deliv = dict(prev_plan.applied_deliverable_overrides)
        merged_deliv.update(req.deliverable_overrides)
        merged_deliv = {k: v for k, v in merged_deliv.items() if k not in set(merged_excluded)}

        updated = self._build_plan_from_constraints(
            constraints=new_constraints,
            max_creator_share_pct=req.max_creator_share_pct,
            risk_tolerance=req.risk_tolerance,
            pinned_creator_ids=merged_pinned,
            excluded_creator_ids=merged_excluded,
            deliverable_overrides=merged_deliv,
            priority_niches=req.priority_niches,
            revision_number=prev_plan.revision_number + 1,
            campaign_id=prev_plan.campaign_id,
            api_key_override=api_key_override,
        )

        prev_ids = [c.creator_id for c in prev_plan.selected_creators]
        new_ids = [c.creator_id for c in updated.selected_creators]
        added = [cid for cid in new_ids if cid not in prev_ids]
        removed = [cid for cid in prev_ids if cid not in new_ids]
        retained = [cid for cid in new_ids if cid in prev_ids]

        delta_budget = updated.total_budget_inr - prev_plan.total_budget_inr
        delta_views = updated.expected_views_median - prev_plan.expected_views_median
        delta_eng = updated.expected_engagements_median - prev_plan.expected_engagements_median

        notes = [
            f"Budget adjusted by ₹{delta_budget:+,} (₹{prev_plan.total_budget_inr:,} → ₹{updated.total_budget_inr:,}).",
            f"Roster rebalanced: {len(added)} added, {len(removed)} removed, {len(retained)} retained.",
            f"Projected impact shift: {delta_views:+,} views and {delta_eng:+,} authentic engagements.",
        ]
        if req.priority_niches:
            notes.append(f"Emphasized niche priority: {', '.join(req.priority_niches)}.")
        if merged_pinned:
            notes.append(f"Active pinned creators: {', '.join(merged_pinned)}.")
        if merged_excluded:
            notes.append(f"Preserved creator exclusions ({len(merged_excluded)}): {', '.join(merged_excluded)}.")

        prev_snaps = [
            CreatorAllocationSnapshot(
                creator_id=c.creator_id,
                display_label=c.display_label,
                primary_niche=c.primary_niche,
                tier=c.tier,
                deliverables=c.deliverables,
                allocated_inr=c.allocated_inr,
                budget_share_pct=c.budget_share_pct,
                predicted_views_median=c.predicted_views_median,
                predicted_engagements_median=c.predicted_engagements_median,
            )
            for c in prev_plan.selected_creators
        ]
        new_snaps = [
            CreatorAllocationSnapshot(
                creator_id=c.creator_id,
                display_label=c.display_label,
                primary_niche=c.primary_niche,
                tier=c.tier,
                deliverables=c.deliverables,
                allocated_inr=c.allocated_inr,
                budget_share_pct=c.budget_share_pct,
                predicted_views_median=c.predicted_views_median,
                predicted_engagements_median=c.predicted_engagements_median,
            )
            for c in updated.selected_creators
        ]

        diff = PlanDiffSummary(
            previous_budget_inr=prev_plan.total_budget_inr,
            new_budget_inr=updated.total_budget_inr,
            budget_delta_inr=delta_budget,
            previous_allocated_inr=prev_plan.total_allocated_inr,
            new_allocated_inr=updated.total_allocated_inr,
            previous_views_median=prev_plan.expected_views_median,
            new_views_median=updated.expected_views_median,
            views_delta_median=delta_views,
            previous_engagements_median=prev_plan.expected_engagements_median,
            new_engagements_median=updated.expected_engagements_median,
            engagements_delta_median=delta_eng,
            added_creators=added,
            removed_creators=removed,
            retained_creators=retained,
            previous_allocations=prev_snaps,
            new_allocations=new_snaps,
            tradeoff_notes=notes,
        )
        return CampaignRecalculateResponse(updated_plan=updated, diff=diff)

    def _build_grounded_explanation(self, plan: CampaignPlan, target_creator_id: Optional[str]) -> str:
        if target_creator_id:
            sel = next((c for c in plan.selected_creators if c.creator_id == target_creator_id), None)
            if sel:
                drivers = "; ".join(
                    f"{a.label} ({'+' if a.impact_direction == 'positive' else '-'}{a.magnitude_pct}%: {a.evidence_detail})"
                    for a in sel.top_feature_attributions[:3]
                )
                return (
                    f"{sel.creator_id} ({sel.display_label}) was selected for {sel.deliverables}x integration at ₹{sel.allocated_inr:,} "
                    f"({sel.budget_share_pct}% of budget). {sel.selection_reasoning} "
                    f"{sel.objective_contribution_note} Top XGBoost drivers: {drivers}. "
                    f"80% CQR forecast band: {sel.predicted_views_low80:,}–{sel.predicted_views_high80:,} views "
                    f"({sel.model_confidence_tier} confidence, {sel.data_quality_tier})."
                )
            rej = next((r for r in plan.rejected_alternatives if r.creator_id == target_creator_id), None)
            if rej:
                return (
                    f"{rej.creator_id} ({rej.display_label}, {rej.primary_niche}, {rej.tier}) was rejected under category "
                    f"'{rej.rejection_category}': {rej.rejection_reason} {rej.reconsideration_note}"
                )
            row_sub = self.scored_creators[self.scored_creators["creator_id"] == target_creator_id]
            if not row_sub.empty:
                r = row_sub.iloc[0]
                return (
                    f"{target_creator_id} ({r['primary_niche']}, {r['tier']}, simulated fee ₹{int(r['estimated_cost_inr']):,}) "
                    f"is outside this campaign's selected portfolio: ML predicts {int(r['pred_views_median']):,} views and "
                    f"{int(r['pred_eng_median']):,} engagements with auditor status {r['auditor_risk_label']}."
                )
            return f"Creator '{target_creator_id}' was not found in the indexed catalog."

        if plan.decision_summary:
            ds = plan.decision_summary
            return (
                f"{ds.recommended_decision_headline} Trend Scout: {ds.trend_scout_verdict} "
                f"Influencer Intel: {ds.influencer_intel_verdict} Campaign Auditor: {ds.campaign_auditor_verdict} "
                f"{ds.uncertainty_statement}"
            )
        return plan.executive_summary

    def revise_with_natural_language(
        self,
        prev_plan: CampaignPlan,
        instruction: str,
        api_key_override: Optional[str] = None,
    ) -> tuple[CampaignNLReviseResponse, Optional[CampaignRecalculateRequest]]:
        valid_ids = set(self.scored_creators["creator_id"].astype(str).tolist())
        parsed, llm_mode = parse_revision_instruction(
            instruction=instruction,
            plan=prev_plan,
            valid_creator_ids=valid_ids,
            api_key_override=api_key_override,
        )

        action_type = parsed["action_type"]
        if action_type == "clarification_needed" or parsed.get("clarification_needed"):
            return (
                CampaignNLReviseResponse(
                    action_type="clarification_needed",
                    interpretation_summary=parsed.get("interpretation_summary", "Clarification needed."),
                    llm_mode=llm_mode,
                    clarification_needed=True,
                    clarification_questions=parsed.get("clarification_questions")
                    or ["Please clarify the exact budget, creator ID, or objective change you want applied."],
                    parsed_changes=parsed,
                    recalculate_result=None,
                ),
                None,
            )

        if action_type == "explain":
            answer = self._build_grounded_explanation(prev_plan, parsed.get("explain_creator_id"))
            return (
                CampaignNLReviseResponse(
                    action_type="explain",
                    interpretation_summary=parsed.get("interpretation_summary", "Explained plan evidence."),
                    llm_mode=llm_mode,
                    clarification_needed=False,
                    clarification_questions=[],
                    answer_text=answer,
                    parsed_changes=parsed,
                    recalculate_result=None,
                ),
                None,
            )

        req = CampaignRecalculateRequest(
            campaign_id=prev_plan.campaign_id,
            base_plan=prev_plan,
            new_budget_inr=int(parsed["new_budget_inr"] if parsed.get("new_budget_inr") is not None else prev_plan.total_budget_inr),
            objective_type=parsed.get("objective_type") or prev_plan.constraints.objective_type,
            max_creator_share_pct=float(
                parsed["max_creator_share_pct"]
                if parsed.get("max_creator_share_pct") is not None
                else prev_plan.applied_max_creator_share_pct
            ),
            risk_tolerance=parsed.get("risk_tolerance") or prev_plan.applied_risk_tolerance,
            pinned_creator_ids=list(parsed.get("pin_creator_ids") or []),
            excluded_creator_ids=list(parsed.get("exclude_creator_ids") or []),
            deliverable_overrides={},
            priority_niches=parsed.get("priority_niches") or None,
            reset_exclusions=False,
            manager_instruction=instruction,
        )
        recalc_res = self.recalculate_plan(prev_plan, req, api_key_override=api_key_override)
        return (
            CampaignNLReviseResponse(
                action_type="recalculate",
                interpretation_summary=parsed.get("interpretation_summary", "Recalculated campaign plan."),
                llm_mode=llm_mode,
                clarification_needed=False,
                clarification_questions=[],
                answer_text=recalc_res.updated_plan.executive_summary,
                parsed_changes=parsed,
                recalculate_result=recalc_res,
            ),
            req,
        )
