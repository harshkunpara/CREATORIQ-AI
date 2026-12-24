"""
Train & score the Campaign Auditor Anomaly & Brand-Suitability Detector (CREATORIQ AI).
Uses Isolation Forest + peer-normalized statistical checks to surface engagement risk signals
and insufficient-evidence flags (never assertions of fraud).
"""

from __future__ import annotations

import json
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import IsolationForest
from sklearn.preprocessing import StandardScaler

ROOT_DIR = Path(__file__).resolve().parent.parent
PROCESSED_DIR = ROOT_DIR / "data" / "processed"
ARTIFACTS_DIR = ROOT_DIR / "ml" / "artifacts"

AUDITOR_FEATURES = [
    "log_median_views",
    "median_eng_rate",
    "mean_like_rate",
    "mean_comment_rate",
    "comment_to_like_ratio",
    "views_cv",
    "max_to_median_ratio",
    "disabled_rate",
    "eng_rate_peer_z",
    "comment_like_peer_z",
]


def train_auditor() -> None:
    ARTIFACTS_DIR.mkdir(parents=True, exist_ok=True)
    creators = pd.read_parquet(PROCESSED_DIR / "creators_profile.parquet").copy()

    creators["log_median_views"] = np.log1p(creators["median_views"].clip(lower=1))
    creators["median_eng_rate"] = creators["median_eng_rate"].fillna(0.0).clip(0.0, 0.5)
    creators["mean_like_rate"] = creators["mean_like_rate"].fillna(0.0).clip(0.0, 0.45)
    creators["mean_comment_rate"] = creators["mean_comment_rate"].fillna(0.0).clip(0.0, 0.25)
    creators["comment_to_like_ratio"] = (
        creators["mean_comment_rate"] / creators["mean_like_rate"].clip(lower=0.0005)
    ).clip(0.0, 5.0)
    creators["views_cv"] = creators["views_cv"].fillna(0.0).clip(0.0, 6.0)
    creators["max_to_median_ratio"] = creators["max_to_median_ratio"].fillna(1.0).clip(1.0, 40.0)
    creators["disabled_rate"] = creators["disabled_rate"].fillna(0.0).clip(0.0, 1.0)

    # Compute peer-normalized z-scores within primary_niche
    niche_stats = creators.groupby("primary_niche").agg(
        er_mu=("median_eng_rate", "mean"),
        er_sd=("median_eng_rate", "std"),
        cl_mu=("comment_to_like_ratio", "mean"),
        cl_sd=("comment_to_like_ratio", "std"),
    )
    creators = creators.join(niche_stats, on="primary_niche")
    creators["eng_rate_peer_z"] = (
        (creators["median_eng_rate"] - creators["er_mu"]) / creators["er_sd"].clip(lower=0.005)
    ).clip(-5.0, 6.0)
    creators["comment_like_peer_z"] = (
        (creators["comment_to_like_ratio"] - creators["cl_mu"]) / creators["cl_sd"].clip(lower=0.05)
    ).clip(-5.0, 6.0)

    sufficient = creators[creators["post_count"] >= 4].copy()
    scaler = StandardScaler()
    X_fit = scaler.fit_transform(sufficient[AUDITOR_FEATURES])

    iso = IsolationForest(
        n_estimators=220,
        contamination=0.09,
        max_samples="auto",
        random_state=42,
        n_jobs=-1,
    )
    iso.fit(X_fit)

    # Score all creators
    X_all = scaler.transform(creators[AUDITOR_FEATURES])
    decision_scores = iso.decision_function(X_all)
    creators["auditor_anomaly_score"] = np.round(decision_scores, 4)

    risk_labels: list[str] = []
    risk_reasons: list[str] = []
    consistency_scores: list[int] = []

    for _, row in creators.iterrows():
        signals: list[str] = []
        posts_n = int(row["post_count"])
        score = float(row["auditor_anomaly_score"])
        er_z = float(row["eng_rate_peer_z"])
        cl_z = float(row["comment_like_peer_z"])
        cv = float(row["views_cv"])
        spike = float(row["max_to_median_ratio"])
        disabled = float(row["disabled_rate"])
        dex_fake = row["dexfluence_fake_followers_pct"]

        if posts_n < 4:
            signals.append(f"Limited public history ({posts_n} posts): insufficient evidence for multi-post baseline.")
        if score < -0.04:
            signals.append(f"Isolation Forest multivariate outlier score ({score:.3f}) relative to category peers.")
        if er_z > 2.4:
            signals.append(f"Engagement rate is +{er_z:.1f} SD above {row['primary_niche']} peers (review for inorganic spikes or viral skewness).")
        elif er_z < -1.8:
            signals.append(f"Engagement rate is {er_z:.1f} SD below {row['primary_niche']} peers.")
        if cl_z > 2.6:
            signals.append(f"Comment-to-like ratio is +{cl_z:.1f} SD above niche baseline (unusual interaction shape).")
        if cv > 1.35:
            signals.append(f"High cross-post view volatility (CV = {cv:.2f}), widening forecast uncertainty.")
        if spike > 7.5 and posts_n >= 4:
            signals.append(f"Single outlier spike ({spike:.1f}x median views) skews historical averages.")
        if disabled > 0.25:
            signals.append(f"{disabled*100:.0f}% of tracked posts had comments disabled, limiting audience audit.")
        if pd.notna(dex_fake) and float(dex_fake) >= 15.0:
            signals.append(f"External Dexfluence benchmark notes {float(dex_fake):.1f}% suspicious follower prevalence signal.")

        if posts_n < 4:
            label = "INSUFFICIENT_EVIDENCE"
        elif score < -0.08 or abs(er_z) > 3.2 or cl_z > 3.5 or disabled > 0.45:
            label = "HIGH_RISK_SIGNAL"
        elif score < 0.0 or cv > 1.35 or spike > 7.5 or abs(er_z) > 2.4 or (pd.notna(dex_fake) and float(dex_fake) >= 15.0):
            label = "ELEVATED_RISK_SIGNAL"
        else:
            label = "LOW_RISK"
            if not signals:
                signals.append(f"Consistent engagement profile across {posts_n} historical posts within normal niche bounds.")

        # Consistency score 0-100 (explicitly framed as behavioral consistency, NOT fraud certainty)
        cons = 88.0 - max(0.0, (cv - 0.5) * 18.0) - max(0.0, -score * 90.0) - (disabled * 25.0)
        if posts_n < 4:
            cons = min(cons, 55.0)
        consistency_scores.append(int(max(15, min(98, round(cons)))))
        risk_labels.append(label)
        risk_reasons.append(json.dumps(signals))

    creators["auditor_risk_label"] = risk_labels
    creators["auditor_risk_signals"] = risk_reasons
    creators["consistency_score"] = consistency_scores

    joblib.dump({"scaler": scaler, "iso_forest": iso, "features": AUDITOR_FEATURES}, ARTIFACTS_DIR / "auditor_model.joblib")
    audit_cols = [
        "creator_id",
        "auditor_anomaly_score",
        "auditor_risk_label",
        "auditor_risk_signals",
        "consistency_score",
        "eng_rate_peer_z",
        "comment_like_peer_z",
        "comment_to_like_ratio",
    ]
    creators[audit_cols].to_parquet(ARTIFACTS_DIR / "creator_audit_scores.parquet", index=False)

    summary = creators["auditor_risk_label"].value_counts().to_dict()
    print("[auditor] Risk signal distribution:", summary)
    (ARTIFACTS_DIR / "auditor_summary.json").write_text(json.dumps({"distribution": summary, "features": AUDITOR_FEATURES}, indent=2), encoding="utf-8")


if __name__ == "__main__":
    train_auditor()
