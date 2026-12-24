"""
Train & evaluate the Influencer Intel ML Prediction System (CREATORIQ AI).
Strict chronological train / calibration / test split with zero future leakage.
Produces point predictors (RF, HistGBR, XGBoost, Ridge) and Conformalized Quantile
Regression (CQR) prediction intervals for both Views and Engagements.
"""

from __future__ import annotations

import json
import math
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import HistGradientBoostingRegressor, RandomForestRegressor
from sklearn.inspection import permutation_importance
from sklearn.linear_model import Ridge
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler
from xgboost import XGBRegressor

ROOT_DIR = Path(__file__).resolve().parent.parent
PROCESSED_DIR = ROOT_DIR / "data" / "processed"
ARTIFACTS_DIR = ROOT_DIR / "ml" / "artifacts"

NUMERIC_FEATURES = [
    "hist_post_count",
    "hist_log_views_mean",
    "hist_log_views_median",
    "hist_log_views_std",
    "hist_log_views_last",
    "hist_log_views_ewma",
    "hist_log_views_recent3",
    "hist_views_trend_slope",
    "hist_log_eng_mean",
    "hist_log_eng_recent3",
    "hist_eng_rate_mean",
    "hist_eng_rate_std",
    "days_since_last_post",
    "hist_max_to_median_views",
    "title_len",
    "tag_count",
    "description_len",
    "has_description",
    "title_has_question",
    "title_has_number",
    "publish_hour",
    "publish_dayofweek",
    "publish_month",
]

CATEGORICAL_FEATURES = ["region", "category_name", "niche"]


def build_causal_post_features(posts_df: pd.DataFrame) -> pd.DataFrame:
    """
    Build strictly causal historical features per post using ONLY prior posts (strictly < publish_dt)
    from the same anonymized creator. Zero future target leakage.
    """
    df = posts_df.sort_values(["creator_id", "publish_dt", "post_id"]).reset_index(drop=True)
    records: list[dict[str, Any]] = []

    for cid, grp in df.groupby("creator_id", sort=False):
        grp = grp.sort_values("publish_dt").reset_index(drop=True)
        log_views_hist: list[float] = []
        log_eng_hist: list[float] = []
        eng_rate_hist: list[float] = []
        views_hist: list[float] = []
        ewma_lv = 0.0
        last_dt = None

        for idx, row in grp.iterrows():
            n_prev = len(log_views_hist)
            if n_prev >= 1:
                lv_arr = np.asarray(log_views_hist, dtype=float)
                le_arr = np.asarray(log_eng_hist, dtype=float)
                er_arr = np.asarray(eng_rate_hist, dtype=float)
                v_arr = np.asarray(views_hist, dtype=float)

                recent3_lv = float(np.mean(lv_arr[-3:]))
                recent3_le = float(np.mean(le_arr[-3:]))
                if n_prev >= 2:
                    xs = np.arange(n_prev, dtype=float)
                    slope = float(np.polyfit(xs, lv_arr, 1)[0])
                else:
                    slope = 0.0
                days_gap = min(180.0, max(0.0, (row["publish_dt"] - last_dt).total_seconds() / 86400.0))
                med_v = float(np.median(v_arr))
                max_med = float(np.max(v_arr) / max(1.0, med_v))

                records.append(
                    {
                        "post_id": row["post_id"],
                        "creator_id": cid,
                        "publish_dt": row["publish_dt"],
                        "region": row["region"],
                        "category_name": row["category_name"],
                        "niche": row["niche"],
                        "views": float(row["views"]),
                        "engagements": float(row["engagements"]),
                        "engagement_rate": float(row["engagement_rate"]),
                        "target_log_views": float(np.log1p(row["views"])),
                        "target_log_eng": float(np.log1p(row["engagements"])),
                        "hist_post_count": float(n_prev),
                        "hist_log_views_mean": float(np.mean(lv_arr)),
                        "hist_log_views_median": float(np.median(lv_arr)),
                        "hist_log_views_std": float(np.std(lv_arr, ddof=0)),
                        "hist_log_views_last": float(lv_arr[-1]),
                        "hist_log_views_ewma": float(ewma_lv),
                        "hist_log_views_recent3": recent3_lv,
                        "hist_views_trend_slope": slope,
                        "hist_log_eng_mean": float(np.mean(le_arr)),
                        "hist_log_eng_recent3": recent3_le,
                        "hist_eng_rate_mean": float(np.mean(er_arr)),
                        "hist_eng_rate_std": float(np.std(er_arr, ddof=0)),
                        "days_since_last_post": float(days_gap),
                        "hist_max_to_median_views": max_med,
                        "title_len": float(row["title_len"]),
                        "tag_count": float(row["tag_count"]),
                        "description_len": float(row["description_len"]),
                        "has_description": float(row["has_description"]),
                        "title_has_question": float(row["title_has_question"]),
                        "title_has_number": float(row["title_has_number"]),
                        "publish_hour": float(row["publish_hour"]),
                        "publish_dayofweek": float(row["publish_dayofweek"]),
                        "publish_month": float(row["publish_month"]),
                    }
                )

            # Update causal history AFTER recording features for current post
            cur_lv = float(np.log1p(row["views"]))
            cur_le = float(np.log1p(row["engagements"]))
            ewma_lv = cur_lv if n_prev == 0 else (0.45 * cur_lv + 0.55 * ewma_lv)
            log_views_hist.append(cur_lv)
            log_eng_hist.append(cur_le)
            eng_rate_hist.append(float(row["engagement_rate"]))
            views_hist.append(float(row["views"]))
            last_dt = row["publish_dt"]

    feat_df = pd.DataFrame(records).sort_values("publish_dt").reset_index(drop=True)
    return feat_df


def make_preprocessor() -> ColumnTransformer:
    return ColumnTransformer(
        transformers=[
            ("num", StandardScaler(), NUMERIC_FEATURES),
            ("cat", OneHotEncoder(handle_unknown="ignore", sparse_output=False), CATEGORICAL_FEATURES),
        ]
    )


def eval_regression(y_true_log: np.ndarray, y_pred_log: np.ndarray) -> dict[str, float]:
    y_true_log = np.asarray(y_true_log, dtype=float)
    y_pred_log = np.clip(np.asarray(y_pred_log, dtype=float), 0.0, 22.0)

    log_mae = float(mean_absolute_error(y_true_log, y_pred_log))
    log_rmse = float(math.sqrt(mean_squared_error(y_true_log, y_pred_log)))
    r2_log = float(r2_score(y_true_log, y_pred_log))

    y_true_raw = np.expm1(y_true_log)
    y_pred_raw = np.expm1(y_pred_log)
    raw_mae = float(mean_absolute_error(y_true_raw, y_pred_raw))
    raw_rmse = float(math.sqrt(mean_squared_error(y_true_raw, y_pred_raw)))
    ape = np.abs(y_true_raw - y_pred_raw) / np.maximum(1.0, y_true_raw)
    mdape = float(np.median(ape))
    return {
        "log_mae": round(log_mae, 4),
        "log_rmse": round(log_rmse, 4),
        "r2_log": round(r2_log, 4),
        "raw_mae": round(raw_mae, 1),
        "raw_rmse": round(raw_rmse, 1),
        "median_ape_pct": round(mdape * 100.0, 2),
    }


def compute_conformal_margin(y_cal: np.ndarray, q_low: np.ndarray, q_high: np.ndarray, alpha: float) -> float:
    scores = np.maximum(q_low - y_cal, y_cal - q_high)
    n = len(scores)
    level = min(1.0, ((1.0 - alpha) * (n + 1)) / n)
    return float(np.quantile(scores, level))


def train_all() -> dict[str, Any]:
    ARTIFACTS_DIR.mkdir(parents=True, exist_ok=True)
    posts = pd.read_parquet(PROCESSED_DIR / "posts_clean.parquet")
    posts["publish_dt"] = pd.to_datetime(posts["publish_dt"], utc=True)

    feat_df = build_causal_post_features(posts)
    # Require >= 2 prior posts so recent-average & trend slope are meaningfully defined
    eligible = feat_df[feat_df["hist_post_count"] >= 2].sort_values("publish_dt").reset_index(drop=True)

    n = len(eligible)
    idx_train = int(n * 0.65)
    idx_cal = int(n * 0.80)

    train_df = eligible.iloc[:idx_train].copy()
    cal_df = eligible.iloc[idx_train:idx_cal].copy()
    test_df = eligible.iloc[idx_cal:].copy()

    # Enforce strict temporal boundary separation (shift ties if any)
    t_cut_1 = train_df["publish_dt"].max()
    cal_df = cal_df[cal_df["publish_dt"] >= t_cut_1].copy()
    t_cut_2 = cal_df["publish_dt"].max()
    test_df = test_df[test_df["publish_dt"] > t_cut_2].copy()

    feature_cols = NUMERIC_FEATURES + CATEGORICAL_FEATURES
    X_train, y_train_v = train_df[feature_cols], train_df["target_log_views"].to_numpy()
    X_cal, y_cal_v = cal_df[feature_cols], cal_df["target_log_views"].to_numpy()
    X_test, y_test_v = test_df[feature_cols], test_df["target_log_views"].to_numpy()

    y_train_e = train_df["target_log_eng"].to_numpy()
    y_cal_e = cal_df["target_log_eng"].to_numpy()
    y_test_e = test_df["target_log_eng"].to_numpy()

    candidates: dict[str, Any] = {
        "Ridge Regression": Ridge(alpha=5.0, random_state=42),
        "Random Forest": RandomForestRegressor(
            n_estimators=220, max_depth=14, min_samples_leaf=5, random_state=42, n_jobs=-1
        ),
        "HistGradientBoosting": HistGradientBoostingRegressor(
            max_iter=260, max_depth=6, learning_rate=0.05, l2_regularization=1.2, random_state=42
        ),
        "XGBoost Regressor": XGBRegressor(
            n_estimators=260,
            max_depth=5,
            learning_rate=0.05,
            subsample=0.85,
            colsample_bytree=0.85,
            reg_lambda=1.5,
            random_state=42,
            n_jobs=-1,
        ),
    }

    trained_models: dict[str, Pipeline] = {}
    cal_results: dict[str, dict[str, float]] = {}
    test_results: dict[str, dict[str, float]] = {}

    for name, estimator in candidates.items():
        pipe = Pipeline([("prep", make_preprocessor()), ("model", estimator)])
        pipe.fit(X_train, y_train_v)
        trained_models[name] = pipe
        cal_pred = pipe.predict(X_cal)
        test_pred = pipe.predict(X_test)
        cal_results[name] = eval_regression(y_cal_v, cal_pred)
        test_results[name] = eval_regression(y_test_v, test_pred)
        print(f"[views][{name}] Cal log_RMSE={cal_results[name]['log_rmse']:.4f} | Test log_RMSE={test_results[name]['log_rmse']:.4f} | Test MdAPE={test_results[name]['median_ape_pct']:.2f}%")

    # Select best model strictly on Calibration fold (NOT Test fold)
    best_model_name = min(cal_results.keys(), key=lambda m: cal_results[m]["log_rmse"])
    best_views_model = trained_models[best_model_name]

    # Train Engagements Model (same best architecture family or HistGBR/XGB)
    eng_pipe = Pipeline(
        [
            ("prep", make_preprocessor()),
            (
                "model",
                XGBRegressor(
                    n_estimators=260,
                    max_depth=5,
                    learning_rate=0.05,
                    subsample=0.85,
                    colsample_bytree=0.85,
                    reg_lambda=1.5,
                    random_state=42,
                    n_jobs=-1,
                ),
            ),
        ]
    )
    eng_pipe.fit(X_train, y_train_e)
    eng_test_metrics = eval_regression(y_test_e, eng_pipe.predict(X_test))

    # Train Conformalized Quantile Regression (CQR) for calibrated 80% & 90% prediction intervals
    q10_pipe = Pipeline(
        [
            ("prep", make_preprocessor()),
            ("model", HistGradientBoostingRegressor(loss="quantile", quantile=0.10, max_iter=220, max_depth=6, learning_rate=0.05, random_state=42)),
        ]
    )
    q90_pipe = Pipeline(
        [
            ("prep", make_preprocessor()),
            ("model", HistGradientBoostingRegressor(loss="quantile", quantile=0.90, max_iter=220, max_depth=6, learning_rate=0.05, random_state=42)),
        ]
    )
    q05_pipe = Pipeline(
        [
            ("prep", make_preprocessor()),
            ("model", HistGradientBoostingRegressor(loss="quantile", quantile=0.05, max_iter=220, max_depth=6, learning_rate=0.05, random_state=42)),
        ]
    )
    q95_pipe = Pipeline(
        [
            ("prep", make_preprocessor()),
            ("model", HistGradientBoostingRegressor(loss="quantile", quantile=0.95, max_iter=220, max_depth=6, learning_rate=0.05, random_state=42)),
        ]
    )
    q10_pipe.fit(X_train, y_train_v)
    q90_pipe.fit(X_train, y_train_v)
    q05_pipe.fit(X_train, y_train_v)
    q95_pipe.fit(X_train, y_train_v)

    cal_q10, cal_q90 = q10_pipe.predict(X_cal), q90_pipe.predict(X_cal)
    cal_q05, cal_q95 = q05_pipe.predict(X_cal), q95_pipe.predict(X_cal)
    margin_80 = compute_conformal_margin(y_cal_v, cal_q10, cal_q90, alpha=0.20)
    margin_90 = compute_conformal_margin(y_cal_v, cal_q05, cal_q95, alpha=0.10)

    # Evaluate empirical test coverage
    test_low80 = q10_pipe.predict(X_test) - margin_80
    test_high80 = q90_pipe.predict(X_test) + margin_80
    test_low90 = q05_pipe.predict(X_test) - margin_90
    test_high90 = q95_pipe.predict(X_test) + margin_90

    cov_80 = float(np.mean((y_test_v >= test_low80) & (y_test_v <= test_high80)))
    cov_90 = float(np.mean((y_test_v >= test_low90) & (y_test_v <= test_high90)))
    print(f"[CQR intervals] Empirical Test Coverage: 80% target -> {cov_80*100:.2f}%, 90% target -> {cov_90*100:.2f}%")

    # Permutation importance on Calibration/Test for transparent explainability
    perm = permutation_importance(best_views_model, X_cal, y_cal_v, n_repeats=8, random_state=42, n_jobs=-1)
    importance_rows = sorted(
        [
            {"feature": col, "importance": round(float(imp), 4), "std": round(float(sd), 4)}
            for col, imp, sd in zip(feature_cols, perm.importances_mean, perm.importances_std)
        ],
        key=lambda x: x["importance"],
        reverse=True,
    )

    # Save trained artifacts
    joblib.dump(best_views_model, ARTIFACTS_DIR / "views_model.joblib")
    joblib.dump(eng_pipe, ARTIFACTS_DIR / "engagements_model.joblib")
    joblib.dump(
        {
            "q10": q10_pipe,
            "q90": q90_pipe,
            "q05": q05_pipe,
            "q95": q95_pipe,
            "margin_80": margin_80,
            "margin_90": margin_90,
        },
        ARTIFACTS_DIR / "cqr_intervals.joblib",
    )

    # Save latest causal snapshot per creator for fast runtime inference
    latest_rows = feat_df.sort_values("publish_dt").groupby("creator_id", as_index=False).last()
    latest_rows.to_parquet(ARTIFACTS_DIR / "creator_latest_features.parquet", index=False)

    metadata = {
        "best_model_name": best_model_name,
        "feature_columns": feature_cols,
        "numeric_features": NUMERIC_FEATURES,
        "categorical_features": CATEGORICAL_FEATURES,
        "splits": {
            "total_eligible_posts": int(len(eligible)),
            "train_count": int(len(train_df)),
            "calibration_count": int(len(cal_df)),
            "test_count": int(len(test_df)),
            "train_period": f"{train_df['publish_dt'].min().date()} to {train_df['publish_dt'].max().date()}",
            "calibration_period": f"{cal_df['publish_dt'].min().date()} to {cal_df['publish_dt'].max().date()}",
            "test_period": f"{test_df['publish_dt'].min().date()} to {test_df['publish_dt'].max().date()}",
        },
        "calibration_metrics": cal_results,
        "test_metrics": test_results,
        "engagements_test_metrics": eng_test_metrics,
        "interval_calibration": {
            "margin_80_log": round(margin_80, 4),
            "margin_90_log": round(margin_90, 4),
            "empirical_coverage_80_pct": round(cov_80 * 100.0, 2),
            "empirical_coverage_90_pct": round(cov_90 * 100.0, 2),
        },
        "feature_importance": importance_rows,
    }
    (ARTIFACTS_DIR / "model_metadata.json").write_text(json.dumps(metadata, indent=2), encoding="utf-8")

    # Persist test predictions frame for EnCode evaluation script
    test_eval_frame = test_df[["post_id", "creator_id", "publish_dt", "region", "category_name", "niche", "hist_post_count", "hist_log_views_recent3", "hist_log_eng_recent3", "target_log_views", "target_log_eng"]].copy()
    test_eval_frame["pred_log_views"] = best_views_model.predict(X_test)
    test_eval_frame["pred_log_eng"] = eng_pipe.predict(X_test)
    test_eval_frame["low80_log"] = test_low80
    test_eval_frame["high80_log"] = test_high80
    test_eval_frame["low90_log"] = test_low90
    test_eval_frame["high90_log"] = test_high90
    test_eval_frame.to_parquet(ARTIFACTS_DIR / "test_predictions.parquet", index=False)
    print("[done] Model training complete and persisted to ml/artifacts/")
    return metadata


if __name__ == "__main__":
    train_all()
