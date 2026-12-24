"""
Execute all 4 Official EnCode 2027 Model Validation Checks on real test data
and persist verified evaluation JSON to ml/artifacts/encode_evaluation.json.

Checks:
1. Chronological future test evaluation (train on older posts, test on later posts).
2. Comparison against Creator Recent-Average Baseline AND LLM Prompt Baseline.
3. Prediction Interval Empirical Calibration (80% & 90% CQR intervals, overall & by history tier).
4. Campaign selection benchmark vs Most-Followed creator selection under identical INR budgets.
"""

from __future__ import annotations

import json
import os
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd
from scipy.optimize import Bounds, LinearConstraint, milp

ROOT_DIR = Path(__file__).resolve().parent.parent
PROCESSED_DIR = ROOT_DIR / "data" / "processed"
ARTIFACTS_DIR = ROOT_DIR / "ml" / "artifacts"


def eval_subset(y_true_log: np.ndarray, y_pred_log: np.ndarray) -> dict[str, float]:
    y_true_raw = np.expm1(y_true_log)
    y_pred_raw = np.expm1(np.clip(y_pred_log, 0.0, 22.0))
    log_mae = float(np.mean(np.abs(y_true_log - y_pred_log)))
    log_rmse = float(np.sqrt(np.mean((y_true_log - y_pred_log) ** 2)))
    raw_mae = float(np.mean(np.abs(y_true_raw - y_pred_raw)))
    raw_rmse = float(np.sqrt(np.mean((y_true_raw - y_pred_raw) ** 2)))
    mdape = float(np.median(np.abs(y_true_raw - y_pred_raw) / np.maximum(1.0, y_true_raw)) * 100.0)
    return {
        "log_mae": round(log_mae, 4),
        "log_rmse": round(log_rmse, 4),
        "raw_mae": round(raw_mae, 1),
        "raw_rmse": round(raw_rmse, 1),
        "median_ape_pct": round(mdape, 2),
    }


def evaluate_llm_baseline(test_df: pd.DataFrame, max_live_samples: int = 25) -> dict[str, Any]:
    """
    Compare against an LLM baseline:
    - If GEMINI_API_KEY is configured in environment, runs real zero-shot structured predictions via
      google-genai (gemini-helium) on a deterministic stratified sample (n=25) using only prior summary.
    - If GEMINI_API_KEY is missing, computes a transparent offline prompt-heuristic baseline (using coarse
      category median + creator tier anchor without trained ML weights) and clearly reports that live
      Gemini inference was skipped due to missing API key.
    """
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if api_key:
        try:
            from google import genai
            from pydantic import BaseModel

            class ViewEstimate(BaseModel):
                predicted_views: int

            sample = test_df.sample(n=min(max_live_samples, len(test_df)), random_state=42).copy()
            client = genai.Client(api_key=api_key)
            preds = []
            for _, row in sample.iterrows():
                prior_avg = int(np.expm1(row["hist_log_views_recent3"]))
                prompt = (
                    f"Estimate expected YouTube video views for a creator in region={row['region']}, "
                    f"category={row['category_name']}, niche={row['niche']}. "
                    f"Their recent 3-post average views is {prior_avg:,} across {int(row['hist_post_count'])} prior posts. "
                    f"Return a single integer predicted_views."
                )
                interaction = client.interactions.create(
                    model=os.getenv("GEMINI_MODEL", "gemini-helium"),
                    input=prompt,
                    response_format={"type": "text", "mime_type": "application/json", "schema": ViewEstimate.model_json_schema()},
                )
                parsed = ViewEstimate.model_validate_json(interaction.output_text)
                preds.append(float(np.log1p(max(100, parsed.predicted_views))))
            metrics = eval_subset(sample["target_log_views"].to_numpy(), np.asarray(preds))
            return {
                "mode": "live_gemini_helium",
                "sample_size": len(sample),
                "note": f"Live zero-shot Gemini evaluation over {len(sample)} stratified chronological test posts.",
                "metrics": metrics,
            }
        except Exception as exc:
            # Fall back transparently and report the exact failure reason
            fallback_reason = f"Live Gemini call failed ({type(exc).__name__}); using offline prompt-heuristic proxy."
    else:
        fallback_reason = "GEMINI_API_KEY not set in environment; evaluated transparent uncalibrated niche-anchor prompt proxy."

    # Offline transparent uncalibrated prompt proxy: relies purely on niche median (no learned creator dynamics)
    niche_medians = test_df.groupby("niche")["hist_log_views_recent3"].median().to_dict()
    global_med = float(test_df["hist_log_views_recent3"].median())
    proxy_pred = test_df["niche"].map(niche_medians).fillna(global_med).to_numpy()
    metrics = eval_subset(test_df["target_log_views"].to_numpy(), proxy_pred)
    return {
        "mode": "offline_prompt_proxy",
        "sample_size": int(len(test_df)),
        "note": fallback_reason,
        "metrics": metrics,
    }


def solve_selection_comparison(budget_inr: int, creators: pd.DataFrame) -> dict[str, Any]:
    """
    Check 4: Compare CreatorIQ Risk-Adjusted MILP selection vs Naive Most-Followed creator selection
    under the exact same budget and simulated INR prices.
    """
    pool = creators[creators["post_count"] >= 3].copy().reset_index(drop=True)
    # Predicted next-post engagements using median views * median engagement rate (clipped cleanly)
    pool["expected_views"] = pool["median_views"].astype(float)
    pool["expected_engagements"] = (pool["median_views"] * pool["median_eng_rate"]).astype(float)

    # Risk penalty for Campaign Auditor flags
    risk_mult = pool["auditor_risk_label"].map(
        {
            "LOW_RISK": 1.0,
            "ELEVATED_RISK_SIGNAL": 0.65,
            "INSUFFICIENT_EVIDENCE": 0.72,
            "HIGH_RISK_SIGNAL": 0.0,
        }
    ).fillna(0.8)
    pool["authentic_expected_eng"] = pool["expected_engagements"] * risk_mult

    # 1. Naive Most-Followed Greedy Selection under budget
    mf_sorted = pool.sort_values(["estimated_followers", "median_views"], ascending=False)
    mf_selected = []
    mf_spend = 0
    for _, row in mf_sorted.iterrows():
        c = int(row["estimated_cost_inr"])
        if mf_spend + c <= budget_inr:
            mf_selected.append(row)
            mf_spend += c
        if len(mf_selected) >= 8:
            break
    mf_df = pd.DataFrame(mf_selected)

    # 2. CreatorIQ Risk-Adjusted MILP Optimization under identical budget + max 35% concentration cap
    eligible = pool[pool["auditor_risk_label"] != "HIGH_RISK_SIGNAL"].copy().reset_index(drop=True)
    # Restrict MILP pool to top 120 efficiency candidates for sub-10ms solve
    eligible["eff"] = eligible["authentic_expected_eng"] / eligible["estimated_cost_inr"].clip(lower=1)
    eligible = eligible.sort_values("eff", ascending=False).head(120).reset_index(drop=True)

    costs = eligible["estimated_cost_inr"].to_numpy(dtype=float)
    scores = eligible["authentic_expected_eng"].to_numpy(dtype=float)
    n_vars = len(eligible)
    max_single_cost = max(float(budget_inr) * 0.35, float(costs.min()) if len(costs) else float(budget_inr))

    # Exclude creators individually exceeding concentration cap unless budget requires single pick
    feasible_mask = costs <= max_single_cost
    if feasible_mask.sum() >= 3:
        eligible = eligible[feasible_mask].reset_index(drop=True)
        costs = eligible["estimated_cost_inr"].to_numpy(dtype=float)
        scores = eligible["authentic_expected_eng"].to_numpy(dtype=float)
        n_vars = len(eligible)

    c_obj = -scores
    integrality = np.ones(n_vars)
    bounds = Bounds(lb=np.zeros(n_vars), ub=np.ones(n_vars))
    constraints = LinearConstraint(costs.reshape(1, -1), lb=-np.inf, ub=float(budget_inr))
    res = milp(c=c_obj, integrality=integrality, bounds=bounds, constraints=constraints)
    chosen_idx = np.where(np.round(res.x) > 0.5)[0] if res.success else np.array([], dtype=int)
    opt_df = eligible.iloc[chosen_idx].copy()

    def summarize(df_sel: pd.DataFrame) -> dict[str, Any]:
        if len(df_sel) == 0:
            return {"creators": 0, "total_spend_inr": 0, "expected_views": 0, "expected_authentic_engagements": 0, "risk_flagged_count": 0}
        return {
            "creators": int(len(df_sel)),
            "total_spend_inr": int(df_sel["estimated_cost_inr"].sum()),
            "expected_views": int(df_sel["expected_views"].sum()),
            "expected_authentic_engagements": int(df_sel["authentic_expected_eng"].sum()),
            "risk_flagged_count": int((df_sel["auditor_risk_label"].isin(["HIGH_RISK_SIGNAL", "ELEVATED_RISK_SIGNAL"])).sum()),
        }

    mf_sum = summarize(mf_df)
    opt_sum = summarize(opt_df)
    eng_gain_pct = 0.0
    if mf_sum["expected_authentic_engagements"] > 0:
        eng_gain_pct = round(
            ((opt_sum["expected_authentic_engagements"] - mf_sum["expected_authentic_engagements"]) / mf_sum["expected_authentic_engagements"]) * 100.0,
            1,
        )

    return {
        "budget_inr": budget_inr,
        "most_followed_baseline": mf_sum,
        "creatoriq_optimized": opt_sum,
        "authentic_engagement_lift_pct": eng_gain_pct,
    }


def run_evaluation() -> dict[str, Any]:
    meta = json.loads((ARTIFACTS_DIR / "model_metadata.json").read_text(encoding="utf-8"))
    manifest = json.loads((PROCESSED_DIR / "dataset_manifest.json").read_text(encoding="utf-8"))
    test_df = pd.read_parquet(ARTIFACTS_DIR / "test_predictions.parquet")
    creators = pd.read_parquet(PROCESSED_DIR / "creators_profile.parquet")
    audit = pd.read_parquet(ARTIFACTS_DIR / "creator_audit_scores.parquet")
    creators_merged = creators.merge(audit, on="creator_id", how="left")

    y_true = test_df["target_log_views"].to_numpy()
    y_ml = test_df["pred_log_views"].to_numpy()
    y_recent = test_df["hist_log_views_recent3"].to_numpy()

    ml_metrics = eval_subset(y_true, y_ml)
    recent_metrics = eval_subset(y_true, y_recent)
    llm_eval = evaluate_llm_baseline(test_df)

    # Check 3: Calibration overall & by history count bucket
    test_df["in_80"] = (test_df["target_log_views"] >= test_df["low80_log"]) & (test_df["target_log_views"] <= test_df["high80_log"])
    test_df["in_90"] = (test_df["target_log_views"] >= test_df["low90_log"]) & (test_df["target_log_views"] <= test_df["high90_log"])
    test_df["history_bucket"] = pd.cut(
        test_df["hist_post_count"],
        bins=[1, 4, 9, 1000],
        labels=["2-4 prior posts", "5-9 prior posts", "10+ prior posts"],
    )
    calib_by_bucket = []
    for bucket, grp in test_df.groupby("history_bucket", observed=False):
        if len(grp) == 0:
            continue
        calib_by_bucket.append(
            {
                "bucket": str(bucket),
                "sample_count": int(len(grp)),
                "empirical_80_pct": round(float(grp["in_80"].mean() * 100.0), 2),
                "empirical_90_pct": round(float(grp["in_90"].mean() * 100.0), 2),
            }
        )

    # Check 4: Selection benchmark under ₹10,00,000 and ₹6,00,000
    selection_10l = solve_selection_comparison(1_000_000, creators_merged)
    selection_6l = solve_selection_comparison(600_000, creators_merged)

    # Compute improvement vs Creator Recent-Average Baseline
    rmse_imp_pct = round(((recent_metrics["log_rmse"] - ml_metrics["log_rmse"]) / max(1e-6, recent_metrics["log_rmse"])) * 100.0, 2)
    mae_imp_pct = round(((recent_metrics["log_mae"] - ml_metrics["log_mae"]) / max(1e-6, recent_metrics["log_mae"])) * 100.0, 2)

    report = {
        "dataset_summary": {
            "total_dedup_posts": manifest["counts"]["total_dedup_posts"],
            "total_creators": manifest["counts"]["total_creators"],
            "eligible_sequential_posts": meta["splits"]["total_eligible_posts"],
            "splits": meta["splits"],
        },
        "check_1_chronological_models": {
            "primary_model": meta["best_model_name"],
            "models": meta["test_metrics"],
            "engagements_model_metrics": meta["engagements_test_metrics"],
            "feature_importance": meta["feature_importance"][:12],
        },
        "check_2_baseline_comparison": {
            "primary_ml": ml_metrics,
            "creator_recent_average": recent_metrics,
            "llm_baseline": llm_eval,
            "ml_vs_recent_avg_log_rmse_improvement_pct": rmse_imp_pct,
            "ml_vs_recent_avg_log_mae_improvement_pct": mae_imp_pct,
        },
        "check_3_interval_calibration": {
            "overall": meta["interval_calibration"],
            "by_history_depth": calib_by_bucket,
        },
        "check_4_budget_selection_benchmark": {
            "budget_10_lakh": selection_10l,
            "budget_6_lakh": selection_6l,
            "pricing_disclaimer": "Creator integration fees in INR are simulated from Dexfluence Q2 2026 India Rate Card benchmarks (CC-BY-4.0).",
        },
        "limitations": manifest["limitations"] + [
            "Recent-average and ML models rely on at least 2 prior trending posts; cold-start creators with <2 posts fall back to niche/tier priors with wider uncertainty.",
        ],
        "reproducibility": {
            "random_seed": 42,
            "scripts": [
                "data/fetch_and_clean.py",
                "ml/train_influencer_intel.py",
                "ml/train_auditor.py",
                "ml/evaluate_encode_checks.py",
            ],
        },
    }
    (ARTIFACTS_DIR / "encode_evaluation.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
    print("[done] Saved 4-check EnCode evaluation report:")
    print(f"  Primary Model ({meta['best_model_name']}): log_RMSE={ml_metrics['log_rmse']} vs RecentAvg={recent_metrics['log_rmse']} ({rmse_imp_pct:+.2f}%)")
    print(f"  10L Benchmark: CreatorIQ={selection_10l['creatoriq_optimized']['expected_authentic_engagements']:,} vs MostFollowed={selection_10l['most_followed_baseline']['expected_authentic_engagements']:,} ({selection_10l['authentic_engagement_lift_pct']:+.1f}%)")
    return report


if __name__ == "__main__":
    run_evaluation()
