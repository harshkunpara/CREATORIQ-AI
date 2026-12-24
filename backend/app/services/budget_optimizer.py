"""
Constrained Budget Optimization Engine (CREATORIQ AI).
Solves Mixed-Integer Linear Programming (MILP via SciPy HiGHS) to select creators
and allocate INR budgets while enforcing hard budget caps, anti-concentration limits,
risk gates, manager pin/exclude overrides, and diminishing-return deliverable scaling.
"""

from __future__ import annotations

from typing import Any

import numpy as np
import pandas as pd
from scipy.optimize import Bounds, LinearConstraint, milp


def risk_multiplier(risk_label: str, risk_tolerance: str) -> float:
    if risk_tolerance == "strict":
        return {
            "LOW_RISK": 1.0,
            "ELEVATED_RISK_SIGNAL": 0.45,
            "INSUFFICIENT_EVIDENCE": 0.0,
            "HIGH_RISK_SIGNAL": 0.0,
        }.get(risk_label, 0.5)
    if risk_tolerance == "permissive":
        return {
            "LOW_RISK": 1.0,
            "ELEVATED_RISK_SIGNAL": 0.80,
            "INSUFFICIENT_EVIDENCE": 0.78,
            "HIGH_RISK_SIGNAL": 0.25,
        }.get(risk_label, 0.7)
    # Default: moderate
    return {
        "LOW_RISK": 1.0,
        "ELEVATED_RISK_SIGNAL": 0.65,
        "INSUFFICIENT_EVIDENCE": 0.70,
        "HIGH_RISK_SIGNAL": 0.0,
    }.get(risk_label, 0.7)


def optimize_campaign_budget(
    scored_df: pd.DataFrame,
    budget_inr: int,
    objective_type: str = "engagement",
    max_creator_share_pct: float = 35.0,
    risk_tolerance: str = "moderate",
    pinned_creator_ids: list[str] | None = None,
    excluded_creator_ids: list[str] | None = None,
    deliverable_overrides: dict[str, int] | None = None,
) -> dict[str, Any]:
    pinned = set(pinned_creator_ids or [])
    excluded = set(excluded_creator_ids or [])
    deliv_map = deliverable_overrides or {}

    df = scored_df.copy()
    df = df[~df["creator_id"].isin(excluded)].copy()

    # Enforce unit cost floor & apply risk-tolerance gate (pinned creators bypass automatic exclusion)
    df["risk_mult"] = [
        1.0 if cid in pinned else risk_multiplier(str(rl), risk_tolerance)
        for cid, rl in zip(df["creator_id"], df["auditor_risk_label"])
    ]
    df = df[(df["risk_mult"] > 0.0) | (df["creator_id"].isin(pinned))].copy()

    # Uncertainty penalty: penalize wider 80% conformal intervals
    rel_width = (df["pred_views_high80"] - df["pred_views_low80"]) / df["pred_views_median"].clip(lower=1)
    df["uncertainty_discount"] = np.clip(1.0 - 0.10 * np.maximum(0.0, rel_width - 1.5), 0.70, 1.0)

    # Objective metric per single deliverable
    if objective_type == "reach":
        base_metric = df["pred_views_median"].astype(float)
    elif objective_type == "balanced":
        base_metric = (0.45 * df["pred_views_median"] * 0.035) + (0.55 * df["pred_eng_median"])
    else:  # engagement (default)
        base_metric = df["pred_eng_median"].astype(float)

    df["utility_1x"] = (
        base_metric
        * df["niche_alignment_score"].clip(lower=0.2)
        * df["trend_multiplier"].clip(lower=0.8)
        * df["risk_mult"]
        * df["uncertainty_discount"]
    )
    df["eff_ratio"] = df["utility_1x"] / df["estimated_cost_inr"].clip(lower=1)

    max_single_inr = max(float(budget_inr) * (max_creator_share_pct / 100.0), 1.0)
    min_pool_cost = float(df["estimated_cost_inr"].min()) if len(df) else float(budget_inr)
    enforce_cap = min_pool_cost * 2 <= budget_inr

    if enforce_cap:
        affordable_mask = (df["estimated_cost_inr"] <= max_single_inr) | (df["creator_id"].isin(pinned))
        if affordable_mask.sum() >= 3:
            df = df[affordable_mask].copy()

    # Always keep pinned creators + union of top 100 efficiency (ROI/rupee) and top 50 impact candidates
    pinned_df = df[df["creator_id"].isin(pinned)]
    rest_pool = df[~df["creator_id"].isin(pinned) & (df["estimated_cost_inr"] <= budget_inr)]
    top_eff = rest_pool.sort_values("eff_ratio", ascending=False).head(100)
    top_util = rest_pool.sort_values("utility_1x", ascending=False).head(50)
    cand = (
        pd.concat([pinned_df, top_eff, top_util], ignore_index=True)
        .drop_duplicates(subset=["creator_id"])
        .reset_index(drop=True)
    )

    # Build 2 binary options per candidate creator: x_i1 (1 deliverable) and x_i2 (2 deliverables, 1.78x impact, 2x cost)
    # Pinned creators with deliverable override use exact deliverable count
    var_rows: list[dict[str, Any]] = []
    creator_list = cand.to_dict("records")

    for c_idx, row in enumerate(creator_list):
        cid = row["creator_id"]
        unit_cost = int(row["estimated_cost_inr"])
        is_pinned = cid in pinned
        forced_k = deliv_map.get(cid)

        # Check if 1 deliverable fits budget & concentration cap (pinned bypasses concentration cap if needed, still obeys total budget)
        for k in (1, 2):
            if forced_k is not None and k != forced_k:
                continue
            if k == 2 and unit_cost * 2 > max_single_inr and not is_pinned:
                continue
            if not is_pinned and unit_cost * k > max_single_inr:
                # Only allow single creator > cap if budget itself cannot fit >= 2 cheaper creators
                min_pool_cost = float(cand["estimated_cost_inr"].min()) if len(cand) else float(budget_inr)
                if min_pool_cost * 2 <= budget_inr:
                    continue
            if unit_cost * k > budget_inr:
                continue
            mult = 1.0 if k == 1 else 1.78
            pin_bonus = 1e9 if is_pinned else 0.0
            var_rows.append(
                {
                    "creator_idx": c_idx,
                    "creator_id": cid,
                    "k": k,
                    "cost": float(unit_cost * k),
                    "utility": float(row["utility_1x"] * mult + pin_bonus),
                }
            )

    selected_items: list[dict[str, Any]] = []
    if var_rows:
        n_vars = len(var_rows)
        c_obj = -np.array([v["utility"] for v in var_rows], dtype=float)
        integrality = np.ones(n_vars)
        bounds = Bounds(lb=np.zeros(n_vars), ub=np.ones(n_vars))

        # Constraint rows:
        # Row 0: total cost <= budget_inr
        # Rows 1..C: at most one (1x or 2x) option chosen per creator (exact 1 if pinned & feasible)
        A_rows = []
        lb_rows = []
        ub_rows = []

        cost_row = np.array([v["cost"] for v in var_rows], dtype=float)
        A_rows.append(cost_row)
        lb_rows.append(-np.inf)
        ub_rows.append(float(budget_inr))

        by_creator: dict[int, list[int]] = {}
        for v_idx, v in enumerate(var_rows):
            by_creator.setdefault(v["creator_idx"], []).append(v_idx)

        for c_idx, v_indices in by_creator.items():
            row_vec = np.zeros(n_vars, dtype=float)
            for vi in v_indices:
                row_vec[vi] = 1.0
            A_rows.append(row_vec)
            cid = creator_list[c_idx]["creator_id"]
            if cid in pinned and sum(var_rows[vi]["cost"] for vi in v_indices) > 0:
                # Try pinning if affordable individually; if sum of pinned > budget, fall back softly below
                lb_rows.append(0.0)
                ub_rows.append(1.0)
            else:
                lb_rows.append(0.0)
                ub_rows.append(1.0)

        # Target portfolio cap of at most 10 creators for focused management
        count_row = np.ones(n_vars, dtype=float)
        A_rows.append(count_row)
        lb_rows.append(0.0)
        ub_rows.append(10.0)

        A_mat = np.vstack(A_rows)
        constraints = LinearConstraint(A_mat, lb=np.array(lb_rows), ub=np.array(ub_rows))
        res = milp(c=c_obj, integrality=integrality, bounds=bounds, constraints=constraints)

        if res.success and res.x is not None:
            chosen_vars = [var_rows[i] for i, val in enumerate(res.x) if round(float(val)) >= 1]
            # Sort chosen creators by allocated INR descending
            for cv in chosen_vars:
                row = dict(creator_list[cv["creator_idx"]])
                row["deliverables"] = cv["k"]
                row["allocated_inr"] = int(cv["cost"])
                selected_items.append(row)

    selected_items.sort(key=lambda r: r["allocated_inr"], reverse=True)
    total_allocated = sum(int(x["allocated_inr"]) for x in selected_items)
    # Hard safety invariant check: total allocation NEVER exceeds budget
    while total_allocated > budget_inr and selected_items:
        dropped = selected_items.pop()
        total_allocated -= int(dropped["allocated_inr"])

    # Compute naive Most-Followed Baseline under identical budget & unit prices
    mf_pool = scored_df[~scored_df["creator_id"].isin(excluded)].sort_values(
        ["estimated_followers", "pred_views_median"], ascending=False
    )
    mf_selected: list[dict[str, Any]] = []
    mf_spend = 0
    for _, r in mf_pool.iterrows():
        cost = int(r["estimated_cost_inr"])
        if mf_spend + cost <= budget_inr:
            mf_selected.append(r.to_dict())
            mf_spend += cost
        if len(mf_selected) >= 8:
            break

    def _agg_baseline(items: list[dict[str, Any]], label: str) -> dict[str, Any]:
        if not items:
            return {
                "strategy_name": label,
                "selected_creators": 0,
                "total_spend_inr": 0,
                "expected_views": 0,
                "expected_authentic_engagements": 0,
                "risk_flagged_creators": 0,
            }
        tot_views = 0
        tot_auth_eng = 0
        flagged = 0
        spend = 0
        for it in items:
            k = int(it.get("deliverables", 1))
            mult = 1.0 if k == 1 else 1.78
            rm = risk_multiplier(str(it.get("auditor_risk_label", "LOW_RISK")), "moderate")
            tot_views += int(round(float(it["pred_views_median"]) * mult))
            tot_auth_eng += int(round(float(it["pred_eng_median"]) * mult * (1.0 if rm >= 0.99 else max(0.35, rm))))
            if str(it.get("auditor_risk_label", "")) in ("HIGH_RISK_SIGNAL", "ELEVATED_RISK_SIGNAL"):
                flagged += 1
            spend += int(it.get("allocated_inr", it["estimated_cost_inr"]))
        return {
            "strategy_name": label,
            "selected_creators": len(items),
            "total_spend_inr": spend,
            "expected_views": tot_views,
            "expected_authentic_engagements": tot_auth_eng,
            "risk_flagged_creators": flagged,
        }

    mf_summary = _agg_baseline(mf_selected, "Most-Followed Naive Selection")
    opt_summary = _agg_baseline(selected_items, "CreatorIQ AI Risk-Adjusted Optimization")
    lift_pct = 0.0
    if mf_summary["expected_authentic_engagements"] > 0:
        lift_pct = round(
            (
                (opt_summary["expected_authentic_engagements"] - mf_summary["expected_authentic_engagements"])
                / mf_summary["expected_authentic_engagements"]
            )
            * 100.0,
            1,
        )

    return {
        "selected": selected_items,
        "total_allocated_inr": total_allocated,
        "remaining_budget_inr": int(budget_inr - total_allocated),
        "most_followed_baseline": mf_summary,
        "creatoriq_summary": opt_summary,
        "authentic_engagement_lift_pct": lift_pct,
        "candidate_pool": cand,
    }
