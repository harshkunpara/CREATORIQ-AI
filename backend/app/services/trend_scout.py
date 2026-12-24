"""
Trend Scout Agent Service (CREATORIQ AI).
Performs time-series trend decomposition, growth calculation, Holt damped linear forecasting,
and campaign topic opportunity detection grounded in processed historical series + Dexfluence Q2 2026 benchmarks.
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd

ROOT_DIR = Path(__file__).resolve().parent.parent.parent.parent
PROCESSED_DIR = ROOT_DIR / "data" / "processed"

DEXFLUENCE_NICHE_KEY_MAP = {
    "Skincare & Beauty": "beauty",
    "College & Youth Lifestyle": "lifestyle",
    "Tech & Gadgets": "tech",
    "Fitness & Wellness": "fitness",
    "Food & Culinary": "food",
    "Education & Career": "education",
    "Finance & Business": "finance",
    "Fashion & Style": "fashion",
    "Gaming & Esports": "gaming",
    "Travel & Vlogs": "travel",
    "Comedy & Sketches": "comedy",
    "Music & Pop Culture": "music",
    "Entertainment & Cinema": "lifestyle",
}


def holt_damped_forecast(series: np.ndarray, horizon: int = 8, alpha: float = 0.42, beta: float = 0.22, phi: float = 0.85) -> tuple[np.ndarray, float]:
    """
    Pure NumPy damped Holt linear trend forecast for non-negative engagement/volume series.
    Returns (forecast_values, residual_rmse_ratio).
    """
    y = np.asarray(series, dtype=float)
    if len(y) == 0:
        return np.zeros(horizon), 1.0
    if len(y) == 1:
        return np.repeat(y[0], horizon), 0.35

    level = float(y[0])
    trend = float(y[1] - y[0]) * 0.5
    fitted = [level]
    for val in y[1:]:
        prev_level = level
        level = alpha * float(val) + (1.0 - alpha) * (level + phi * trend)
        trend = beta * (level - prev_level) + (1.0 - beta) * phi * trend
        fitted.append(max(0.0, level + phi * trend))

    residuals = y - np.asarray(fitted)
    rmse_ratio = float(np.sqrt(np.mean(residuals ** 2)) / max(1e-6, float(np.mean(y))))

    preds = []
    damp_sum = 0.0
    for h in range(1, horizon + 1):
        damp_sum += phi ** h
        preds.append(max(0.0, level + damp_sum * trend))
    return np.asarray(preds, dtype=float), rmse_ratio


class TrendScoutService:
    def __init__(self) -> None:
        self.trend_df = pd.read_parquet(PROCESSED_DIR / "trend_series.parquet")
        self.trend_df["period"] = pd.to_datetime(self.trend_df["period"])
        self.benchmarks = json.loads((PROCESSED_DIR / "dexfluence_benchmarks.json").read_text(encoding="utf-8"))
        self.niche_qoq = self.benchmarks.get("niche_growth_qoq", {})
        self.niche_share = self.benchmarks.get("niche_share_pct", {})
        self.regional_growth = self.benchmarks.get("regional_language_growth_qoq", {})

    def analyze_all_trends(self, horizon_weeks: int = 8, focus_niches: list[str] | None = None) -> dict[str, Any]:
        focus_set = set(focus_niches or [])
        niche_summaries: list[dict[str, Any]] = []

        for niche, grp in self.trend_df.groupby("niche"):
            # Aggregate cleanly to monthly bins when data has long sparse gaps between 2018 & 2020
            g = grp.sort_values("period").copy()
            g["ym"] = g["period"].dt.to_period("M").dt.to_timestamp()
            monthly = (
                g.groupby("ym", as_index=False)
                .agg(
                    post_volume=("post_volume", "sum"),
                    unique_creators=("unique_creators", "sum"),
                    total_views=("total_views", "sum"),
                    median_views=("median_views", "median"),
                    mean_engagement_rate=("mean_engagement_rate", "mean"),
                )
                .sort_values("ym")
                .reset_index(drop=True)
            )
            if len(monthly) < 3:
                continue

            # Compute engagement rate (%) & volume trajectory
            eng_series = (monthly["mean_engagement_rate"].to_numpy(dtype=float)) * 100.0
            vol_series = monthly["post_volume"].to_numpy(dtype=float)
            views_series = monthly["median_views"].to_numpy(dtype=float)

            # Growth from earlier half to recent half
            mid = max(1, len(monthly) // 2)
            early_eng = float(np.mean(eng_series[:mid]))
            late_eng = float(np.mean(eng_series[mid:]))
            hist_eng_growth_pct = ((late_eng - early_eng) / max(0.05, early_eng)) * 100.0

            early_vol = float(np.mean(vol_series[:mid]))
            late_vol = float(np.mean(vol_series[mid:]))
            hist_vol_growth_pct = ((late_vol - early_vol) / max(1.0, early_vol)) * 100.0

            # Holt forecast on engagement rate & median views
            fc_eng, eng_err = holt_damped_forecast(eng_series, horizon=min(6, max(3, horizon_weeks // 2)))
            fc_views, _ = holt_damped_forecast(views_series, horizon=min(6, max(3, horizon_weeks // 2)))

            dex_key = DEXFLUENCE_NICHE_KEY_MAP.get(str(niche), "lifestyle")
            dex_qoq_pct = float(self.niche_qoq.get(dex_key, 0.08)) * 100.0
            dex_share_pct = float(self.niche_share.get(dex_key, 5.0))

            # Composite trend momentum combining historical series direction + Dexfluence Q2 2026 QoQ growth
            forecast_delta_pct = ((float(fc_eng[-1]) - float(eng_series[-1])) / max(0.05, float(eng_series[-1]))) * 100.0
            composite_momentum = 0.50 * dex_qoq_pct + 0.30 * np.clip(hist_eng_growth_pct, -40, 80) + 0.20 * np.clip(forecast_delta_pct, -30, 50)

            if composite_momentum >= 22.0:
                direction = "Emerging"
            elif composite_momentum >= 8.0:
                direction = "Rising"
            elif composite_momentum >= -5.0:
                direction = "Stable"
            else:
                direction = "Declining"

            # Evidence-grounded trend confidence tier (never arbitrary percentages)
            total_posts = int(monthly["post_volume"].sum())
            if len(monthly) >= 8 and total_posts >= 300 and eng_err < 0.45:
                confidence_tier = "High"
            elif len(monthly) >= 5 and total_posts >= 100:
                confidence_tier = "Moderate"
            else:
                confidence_tier = "Low"

            last_dt = monthly["ym"].iloc[-1]
            history_points = [
                {
                    "period": row["ym"].strftime("%Y-%m"),
                    "kind": "historical",
                    "engagement_rate_pct": round(float(row["mean_engagement_rate"] * 100.0), 2),
                    "median_views": int(row["median_views"]),
                    "post_volume": int(row["post_volume"]),
                }
                for _, row in monthly.iterrows()
            ]
            forecast_points = []
            for step_i, (fe, fv) in enumerate(zip(fc_eng, fc_views), start=1):
                fut_dt = last_dt + pd.DateOffset(months=step_i)
                forecast_points.append(
                    {
                        "period": fut_dt.strftime("F+%dm" % step_i),
                        "kind": "forecast",
                        "engagement_rate_pct": round(float(fe), 2),
                        "median_views": int(max(1000.0, fv)),
                        "post_volume": None,
                    }
                )

            explanation = (
                f"{niche}: {direction} momentum ({dex_qoq_pct:+.0f}% India Q2 2026 QoQ benchmark, "
                f"{hist_eng_growth_pct:+.1f}% historical engagement shift across {total_posts:,} tracked posts; "
                f"Holt damped forecast projects {fc_eng[-1]:.2f}% avg engagement rate)."
            )

            niche_summaries.append(
                {
                    "niche": str(niche),
                    "direction": direction,
                    "confidence_tier": confidence_tier,
                    "is_campaign_match": str(niche) in focus_set,
                    "total_posts": total_posts,
                    "months_observed": int(len(monthly)),
                    "current_engagement_rate_pct": round(float(eng_series[-1]), 2),
                    "forecast_engagement_rate_pct": round(float(fc_eng[-1]), 2),
                    "historical_eng_growth_pct": round(hist_eng_growth_pct, 1),
                    "historical_volume_growth_pct": round(hist_vol_growth_pct, 1),
                    "india_qoq_growth_pct": round(dex_qoq_pct, 1),
                    "india_market_share_pct": round(dex_share_pct, 1),
                    "composite_momentum_score": round(float(composite_momentum), 1),
                    "holt_fit_error_ratio": round(eng_err, 3),
                    "explanation": explanation,
                    "series": history_points + forecast_points,
                }
            )

        niche_summaries.sort(key=lambda x: (x["is_campaign_match"], x["composite_momentum_score"]), reverse=True)

        emerging = [x["niche"] for x in niche_summaries if x["direction"] in ("Emerging", "Rising")][:5]
        declining = [x["niche"] for x in niche_summaries if x["direction"] == "Declining"]

        return {
            "source_attribution": "Historical CC0 YouTube post time-series (2017-2020) + Dexfluence Q2 2026 India Niche Benchmarks (CC-BY-4.0)",
            "horizon_weeks": horizon_weeks,
            "emerging_opportunities": emerging,
            "declining_or_soft_topics": declining,
            "regional_india_growth_qoq_pct": {k: round(v * 100.0, 1) for k, v in self.regional_growth.items()},
            "niches": niche_summaries,
        }

    def get_niche_signal_map(self, focus_niches: list[str]) -> dict[str, dict[str, Any]]:
        analysis = self.analyze_all_trends(horizon_weeks=8, focus_niches=focus_niches)
        return {item["niche"]: item for item in analysis["niches"]}
