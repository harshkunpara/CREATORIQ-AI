"""
Influencer Intel Agent Service (CREATORIQ AI).
Runs real joblib-loaded Scikit-learn / XGBoost + Conformalized Quantile Regression (CQR) inference
for creator views & engagement predictions, computes counterfactual feature attributions,
and explicitly communicates data quality, uncertainty, and failure modes.
"""

from __future__ import annotations

import json
import math
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd

from ml.train_influencer_intel import CATEGORICAL_FEATURES, NUMERIC_FEATURES

ROOT_DIR = Path(__file__).resolve().parent.parent.parent.parent
PROCESSED_DIR = ROOT_DIR / "data" / "processed"
ARTIFACTS_DIR = ROOT_DIR / "ml" / "artifacts"

FEATURE_HUMAN_LABELS = {
    "hist_log_views_ewma": "Recent Weighted View Momentum (EWMA)",
    "hist_log_views_recent3": "3-Post Recent View Average",
    "hist_log_views_median": "Historical Median View Scale",
    "hist_log_views_mean": "Lifetime Mean View Scale",
    "hist_views_trend_slope": "Cross-Post Growth Trajectory",
    "hist_eng_rate_mean": "Historical Engagement Rate",
    "hist_post_count": "Tracked Post Depth",
    "hist_log_views_std": "Audience Consistency / Volatility",
    "days_since_last_post": "Posting Recency & Cadence",
    "niche": "Content Niche Alignment",
    "region": "Audience Geography",
    "category_name": "Platform Category Benchmark",
}


class InfluencerIntelService:
    def __init__(self) -> None:
        self.views_model = joblib.load(ARTIFACTS_DIR / "views_model.joblib")
        self.eng_model = joblib.load(ARTIFACTS_DIR / "engagements_model.joblib")
        self.cqr = joblib.load(ARTIFACTS_DIR / "cqr_intervals.joblib")
        self.metadata = json.loads((ARTIFACTS_DIR / "model_metadata.json").read_text(encoding="utf-8"))

        self.creators_df = pd.read_parquet(PROCESSED_DIR / "creators_profile.parquet")
        self.latest_features_df = pd.read_parquet(ARTIFACTS_DIR / "creator_latest_features.parquet")
        self.posts_df = pd.read_parquet(PROCESSED_DIR / "posts_clean.parquet")
        self.posts_df["publish_dt"] = pd.to_datetime(self.posts_df["publish_dt"], utc=True)

        # Build fast lookup frame combining creator profile + latest causal ML feature vector
        self.inference_df = self._build_inference_table()

        # Dataset baselines for counterfactual local feature attribution
        self.feature_cols = NUMERIC_FEATURES + CATEGORICAL_FEATURES
        self.medians = {col: float(self.inference_df[col].median()) for col in NUMERIC_FEATURES}

    def _build_inference_table(self) -> pd.DataFrame:
        merged = self.creators_df.merge(
            self.latest_features_df[
                ["creator_id"] + NUMERIC_FEATURES
            ],
            on="creator_id",
            how="left",
        )
        # Fill cold-start creators (post_count == 1) safely from their single observed post
        merged["hist_post_count"] = merged["hist_post_count"].fillna(merged["post_count"].astype(float))
        merged["hist_log_views_mean"] = merged["hist_log_views_mean"].fillna(np.log1p(merged["mean_views"].clip(lower=1)))
        merged["hist_log_views_median"] = merged["hist_log_views_median"].fillna(np.log1p(merged["median_views"].clip(lower=1)))
        merged["hist_log_views_std"] = merged["hist_log_views_std"].fillna(0.5)
        merged["hist_log_views_last"] = merged["hist_log_views_last"].fillna(merged["hist_log_views_median"])
        merged["hist_log_views_ewma"] = merged["hist_log_views_ewma"].fillna(merged["hist_log_views_median"])
        merged["hist_log_views_recent3"] = merged["hist_log_views_recent3"].fillna(merged["hist_log_views_median"])
        merged["hist_views_trend_slope"] = merged["hist_views_trend_slope"].fillna(0.0)
        merged["hist_log_eng_mean"] = merged["hist_log_eng_mean"].fillna(np.log1p((merged["median_views"] * merged["median_eng_rate"]).clip(lower=1)))
        merged["hist_log_eng_recent3"] = merged["hist_log_eng_recent3"].fillna(merged["hist_log_eng_mean"])
        merged["hist_eng_rate_mean"] = merged["hist_eng_rate_mean"].fillna(merged["mean_eng_rate"])
        merged["hist_eng_rate_std"] = merged["hist_eng_rate_std"].fillna(0.01)
        merged["days_since_last_post"] = merged["days_since_last_post"].fillna(14.0)
        merged["hist_max_to_median_views"] = merged["hist_max_to_median_views"].fillna(merged["max_to_median_ratio"])
        merged["title_len"] = merged["title_len"].fillna(48.0)
        merged["tag_count"] = merged["tag_count"].fillna(12.0)
        merged["description_len"] = merged["description_len"].fillna(450.0)
        merged["has_description"] = merged["has_description"].fillna(1.0)
        merged["title_has_question"] = merged["title_has_question"].fillna(0.0)
        merged["title_has_number"] = merged["title_has_number"].fillna(0.0)
        merged["publish_hour"] = merged["publish_hour"].fillna(14.0)
        merged["publish_dayofweek"] = merged["publish_dayofweek"].fillna(4.0)
        merged["publish_month"] = merged["publish_month"].fillna(6.0)
        merged["category_name"] = merged["primary_category"]
        merged["niche"] = merged["primary_niche"]
        return merged

    def batch_predict(self, subset_df: pd.DataFrame | None = None) -> pd.DataFrame:
        df = self.inference_df if subset_df is None else subset_df
        X = df[self.feature_cols]

        pred_lv = np.clip(self.views_model.predict(X), 0.0, 21.0)
        pred_le = np.clip(self.eng_model.predict(X), 0.0, 19.0)

        low80_lv = np.maximum(0.0, self.cqr["q10"].predict(X) - self.cqr["margin_80"])
        high80_lv = np.minimum(21.5, self.cqr["q90"].predict(X) + self.cqr["margin_80"])
        # Ensure coherent ordering around point prediction
        low80_lv = np.minimum(low80_lv, pred_lv * 0.96)
        high80_lv = np.maximum(high80_lv, pred_lv * 1.03)

        out = df.copy()
        out["pred_views_median"] = np.round(np.expm1(pred_lv)).astype(int)
        out["pred_views_low80"] = np.round(np.expm1(low80_lv)).astype(int)
        out["pred_views_high80"] = np.round(np.expm1(high80_lv)).astype(int)
        out["pred_eng_median"] = np.round(np.expm1(pred_le)).astype(int)
        # Scale engagement bounds proportionally to view interval + baseline engagement stability
        ratio_low = np.clip(out["pred_views_low80"] / out["pred_views_median"].clip(lower=1), 0.15, 0.95)
        ratio_high = np.clip(out["pred_views_high80"] / out["pred_views_median"].clip(lower=1), 1.05, 5.5)
        out["pred_eng_low80"] = np.round(out["pred_eng_median"] * ratio_low).astype(int)
        out["pred_eng_high80"] = np.round(out["pred_eng_median"] * ratio_high).astype(int)
        out["pred_eng_rate_pct"] = np.round((out["pred_eng_median"] / out["pred_views_median"].clip(lower=1)) * 100.0, 2)
        return out

    def explain_single_creator(self, row: pd.Series) -> dict[str, Any]:
        """Compute local perturbation feature attributions & uncertainty/what-could-go-wrong diagnostics."""
        base_df = pd.DataFrame([row[self.feature_cols].to_dict()])
        base_log_pred = float(self.views_model.predict(base_df)[0])

        key_drivers = [
            "hist_log_views_ewma",
            "hist_views_trend_slope",
            "hist_eng_rate_mean",
            "hist_post_count",
            "hist_log_views_std",
            "days_since_last_post",
        ]
        attributions = []
        for feat in key_drivers:
            cf = base_df.copy()
            cf[feat] = self.medians[feat]
            cf_log_pred = float(self.views_model.predict(cf)[0])
            delta_log = base_log_pred - cf_log_pred
            pct_shift = (math.expm1(abs(delta_log)) * 100.0) if abs(delta_log) < 3.0 else 200.0
            pct_shift = round(min(250.0, pct_shift), 1)
            direction = "positive" if delta_log > 0.03 else ("negative" if delta_log < -0.03 else "neutral")

            val = float(row[feat])
            if feat == "hist_log_views_ewma":
                detail = f"Weighted recent view momentum ≈ {int(math.expm1(val)):,} vs dataset median {int(math.expm1(self.medians[feat])):,}"
            elif feat == "hist_views_trend_slope":
                detail = f"Historical cross-post slope {val:+.3f} log-views/post"
            elif feat == "hist_eng_rate_mean":
                detail = f"Historical engagement rate {val*100:.2f}% vs median {self.medians[feat]*100:.2f}%"
            elif feat == "hist_post_count":
                detail = f"{int(row['post_count'])} tracked historical posts"
            elif feat == "hist_log_views_std":
                detail = f"Historical log-view dispersion σ={val:.2f}"
            else:
                detail = f"{val:.0f} days between recent tracked uploads"

            attributions.append(
                {
                    "feature": feat,
                    "label": FEATURE_HUMAN_LABELS.get(feat, feat),
                    "impact_direction": direction,
                    "magnitude_pct": pct_shift,
                    "evidence_detail": detail,
                }
            )
        attributions.sort(key=lambda x: x["magnitude_pct"], reverse=True)

        # Data quality & uncertainty tier (explicitly NOT a fake confidence %)
        post_count = int(row["post_count"])
        if post_count >= 10:
            data_quality = "Rich History (10+ posts)"
        elif post_count >= 5:
            data_quality = "Moderate History (5-9 posts)"
        else:
            data_quality = "Limited History (<5 posts)"

        pred_med = max(1, int(row["pred_views_median"]))
        rel_width = (int(row["pred_views_high80"]) - int(row["pred_views_low80"])) / pred_med
        if post_count >= 8 and rel_width <= 2.4:
            model_conf = "High"
        elif post_count >= 4 and rel_width <= 4.2:
            model_conf = "Moderate"
        else:
            model_conf = "Low"

        what_wrong: list[str] = []
        if post_count < 5:
            what_wrong.append(f"Sparse creator history ({post_count} posts) increases sensitivity to single-video variance.")
        if float(row.get("views_cv", 0.0)) > 1.0:
            what_wrong.append(f"High historical view volatility (CV = {float(row['views_cv']):.2f}) means sponsored posts can swing widely.")
        if rel_width > 3.0:
            what_wrong.append(f"Wide 80% conformal prediction band ({int(row['pred_views_low80']):,} – {int(row['pred_views_high80']):,} views) reflects uncertain reach.")
        if float(row.get("hist_views_trend_slope", 0.0)) < -0.05:
            what_wrong.append("Recent post trajectory shows a mild downward slope; brand integration creative must outperform recent baseline.")
        if not what_wrong:
            what_wrong.append("Training data reflects trending-eligible uploads; non-viral product integration may land near the lower half of the 80% prediction band.")

        return {
            "attributions": attributions[:5],
            "data_quality_tier": data_quality,
            "model_confidence_tier": model_conf,
            "what_could_go_wrong": what_wrong,
        }

    def get_creator_post_history(self, creator_id: str, limit: int = 30) -> list[dict[str, Any]]:
        sub = self.posts_df[self.posts_df["creator_id"] == creator_id].sort_values("publish_dt", ascending=True).tail(limit)
        return [
            {
                "post_id": str(r["post_id"]),
                "publish_dt": r["publish_dt"].strftime("%Y-%m-%d"),
                "niche": str(r["niche"]),
                "views": int(r["views"]),
                "likes": int(r["likes"]),
                "comment_count": int(r["comment_count"]),
                "engagement_rate": round(float(r["engagement_rate"]) * 100.0, 2),
            }
            for _, r in sub.iterrows()
        ]
