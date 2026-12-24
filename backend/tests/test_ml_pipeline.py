"""Tests for ML pipeline artifacts, chronological split integrity, and CQR coverage."""

from __future__ import annotations

import json
from pathlib import Path
import pandas as pd

ROOT_DIR = Path(__file__).resolve().parent.parent.parent
PROCESSED_DIR = ROOT_DIR / "data" / "processed"
ARTIFACTS_DIR = ROOT_DIR / "ml" / "artifacts"


def test_processed_datasets_exist_and_anonymized() -> None:
    posts = pd.read_parquet(PROCESSED_DIR / "posts_clean.parquet")
    creators = pd.read_parquet(PROCESSED_DIR / "creators_profile.parquet")
    assert len(posts) > 10_000
    assert len(creators) > 1_000
    # Ensure raw channel identifiers were stripped
    assert "channel_title" not in posts.columns
    assert "channel_title" not in creators.columns
    assert all(str(cid).startswith("CR-") for cid in creators["creator_id"].head(50))


def test_chronological_evaluation_and_baselines() -> None:
    eval_data = json.loads((ARTIFACTS_DIR / "encode_evaluation.json").read_text(encoding="utf-8"))
    splits = eval_data["dataset_summary"]["splits"]
    assert splits["train_count"] > 1000
    assert splits["calibration_count"] > 200
    assert splits["test_count"] > 500

    c2 = eval_data["check_2_baseline_comparison"]
    assert c2["primary_ml"]["log_rmse"] > 0
    assert c2["creator_recent_average"]["log_rmse"] > 0
    # Trained ML should beat or improve upon naive recent-avg & uncalibrated prompt proxy
    assert c2["primary_ml"]["log_rmse"] <= c2["creator_recent_average"]["log_rmse"]

    c3 = eval_data["check_3_interval_calibration"]["overall"]
    assert 60.0 <= c3["empirical_coverage_80_pct"] <= 95.0
    assert 75.0 <= c3["empirical_coverage_90_pct"] <= 98.5

    c4 = eval_data["check_4_budget_selection_benchmark"]["budget_10_lakh"]
    assert c4["creatoriq_optimized"]["total_spend_inr"] <= 1_000_000
    assert c4["creatoriq_optimized"]["expected_authentic_engagements"] > c4["most_followed_baseline"]["expected_authentic_engagements"]


def test_ml_module_import_and_live_inference() -> None:
    from ml.train_influencer_intel import CATEGORICAL_FEATURES, NUMERIC_FEATURES
    from backend.app.services.influencer_intel import InfluencerIntelService

    assert len(NUMERIC_FEATURES) > 10
    assert len(CATEGORICAL_FEATURES) == 3

    svc = InfluencerIntelService()
    sample = svc.inference_df.head(5).copy()
    preds = svc.batch_predict(sample)
    assert len(preds) == 5
    assert (preds["pred_views_median"] > 0).all()
    assert (preds["pred_views_low80"] <= preds["pred_views_median"]).all()
    assert (preds["pred_views_median"] <= preds["pred_views_high80"]).all()
