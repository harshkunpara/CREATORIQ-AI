"""
Generate the official <= 5-page EnCode 2027 Technical PDF Report (docs/CREATORIQ_AI_EnCode2027_Report.pdf)
strictly grounded in real observed evaluation metrics from ml/artifacts/encode_evaluation.json
and data/processed/dataset_manifest.json.
"""

from __future__ import annotations

import io
import json
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import Image, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

ROOT_DIR = Path(__file__).resolve().parent.parent
PROCESSED_DIR = ROOT_DIR / "data" / "processed"
ARTIFACTS_DIR = ROOT_DIR / "ml" / "artifacts"
OUT_PDF = ROOT_DIR / "docs" / "CREATORIQ_AI_EnCode2027_Report.pdf"


def build_charts(eval_data: dict) -> tuple[io.BytesIO, io.BytesIO]:
    # Chart 1: Model & Baseline Log-RMSE Comparison
    c1 = eval_data["check_1_chronological_models"]["models"]
    c2 = eval_data["check_2_baseline_comparison"]
    labels = ["XGBoost\n(Primary)", "Ridge\nReg.", "HistGBR", "Random\nForest", "Recent-3\nAvg", "LLM Prompt\nProxy"]
    vals = [
        c1["XGBoost Regressor"]["log_rmse"],
        c1["Ridge Regression"]["log_rmse"],
        c1["HistGradientBoosting"]["log_rmse"],
        c1["Random Forest"]["log_rmse"],
        c2["creator_recent_average"]["log_rmse"],
        c2["llm_baseline"]["metrics"]["log_rmse"],
    ]
    bar_colors = ["#1d4ed8", "#3b82f6", "#60a5fa", "#8b5cf6", "#f59e0b", "#ef4444"]

    fig1, ax1 = plt.subplots(figsize=(5.4, 2.3), dpi=180)
    bars = ax1.bar(labels, vals, color=bar_colors, width=0.58)
    ax1.set_ylabel("Chronological Test Log-RMSE", fontsize=8)
    ax1.set_title("Check 1 & 2: Chronological Test Error (Lower is Better)", fontsize=9, fontweight="bold")
    ax1.set_ylim(0, max(vals) * 1.22)
    ax1.tick_params(axis="both", labelsize=7.5)
    ax1.grid(axis="y", linestyle="--", alpha=0.35)
    for b, v in zip(bars, vals):
        ax1.text(b.get_x() + b.get_width() / 2, v + 0.025, f"{v:.3f}", ha="center", va="bottom", fontsize=7, fontweight="bold")
    fig1.tight_layout()
    buf1 = io.BytesIO()
    fig1.savefig(buf1, format="png")
    buf1.seek(0)
    plt.close(fig1)

    # Chart 2: Check 4 Budget Selection Comparison (₹10L & ₹6L)
    b10 = eval_data["check_4_budget_selection_benchmark"]["budget_10_lakh"]
    b6 = eval_data["check_4_budget_selection_benchmark"]["budget_6_lakh"]
    fig2, ax2 = plt.subplots(figsize=(5.4, 2.3), dpi=180)
    x = [0, 1]
    width = 0.34
    mf_vals = [
        b10["most_followed_baseline"]["expected_authentic_engagements"] / 1000.0,
        b6["most_followed_baseline"]["expected_authentic_engagements"] / 1000.0,
    ]
    iq_vals = [
        b10["creatoriq_optimized"]["expected_authentic_engagements"] / 1000.0,
        b6["creatoriq_optimized"]["expected_authentic_engagements"] / 1000.0,
    ]
    r1 = ax2.bar([i - width / 2 for i in x], mf_vals, width, label="Most-Followed Naive", color="#94a3b8")
    r2 = ax2.bar([i + width / 2 for i in x], iq_vals, width, label="CreatorIQ MILP", color="#2563eb")
    ax2.set_xticks(x)
    ax2.set_xticklabels(["INR 10,00,000 Budget", "INR 6,00,000 Budget"], fontsize=8)
    ax2.set_ylabel("Expected Auth. Engagements (K)", fontsize=8)
    ax2.set_title("Check 4: Authentic Engagement Under Identical Budgets", fontsize=9, fontweight="bold")
    ax2.legend(fontsize=7.5, frameon=False)
    ax2.set_ylim(0, max(mf_vals + iq_vals + [10]) * 1.22)
    ax2.grid(axis="y", linestyle="--", alpha=0.35)
    for bars_grp in (r1, r2):
        for b in bars_grp:
            h = b.get_height()
            ax2.text(b.get_x() + b.get_width() / 2, h + max(iq_vals + [1]) * 0.02, f"{h:.0f}K", ha="center", va="bottom", fontsize=7, fontweight="bold")
    fig2.tight_layout()
    buf2 = io.BytesIO()
    fig2.savefig(buf2, format="png")
    buf2.seek(0)
    plt.close(fig2)
    return buf1, buf2


def generate_pdf_report() -> int:
    eval_data = json.loads((ARTIFACTS_DIR / "encode_evaluation.json").read_text(encoding="utf-8"))
    manifest = json.loads((PROCESSED_DIR / "dataset_manifest.json").read_text(encoding="utf-8"))
    auditor_sum = json.loads((ARTIFACTS_DIR / "auditor_summary.json").read_text(encoding="utf-8"))

    chart1_buf, chart2_buf = build_charts(eval_data)

    doc = SimpleDocTemplate(
        str(OUT_PDF),
        pagesize=A4,
        leftMargin=14 * mm,
        rightMargin=14 * mm,
        topMargin=13 * mm,
        bottomMargin=13 * mm,
    )
    styles = getSampleStyleSheet()
    title_s = ParagraphStyle("RepTitle", parent=styles["Heading1"], fontSize=16, leading=19, textColor=colors.HexColor("#0f172a"), spaceAfter=2)
    sub_s = ParagraphStyle("RepSub", parent=styles["Normal"], fontSize=9, textColor=colors.HexColor("#3b82f6"), spaceAfter=8)
    h2_s = ParagraphStyle("RepH2", parent=styles["Heading2"], fontSize=11, leading=13, textColor=colors.HexColor("#1e3a8a"), spaceBefore=7, spaceAfter=3)
    body_s = ParagraphStyle("RepBody", parent=styles["Normal"], fontSize=8.6, leading=11.8, textColor=colors.HexColor("#1e293b"), spaceAfter=3)

    ds = eval_data["dataset_summary"]
    splits = ds["splits"]
    c1 = eval_data["check_1_chronological_models"]
    c2 = eval_data["check_2_baseline_comparison"]
    c3 = eval_data["check_3_interval_calibration"]
    c4 = eval_data["check_4_budget_selection_benchmark"]
    b10 = c4["budget_10_lakh"]
    b6 = c4["budget_6_lakh"]

    story = [
        Paragraph("CREATORIQ AI — Technical Report (EnCode 2027 | IIT Guwahati)", title_s),
        Paragraph("Don't Guess. Predict. Invest. Grow. — AI-Native Influencer Intelligence & Constrained Budget Optimization", sub_s),

        Paragraph("1. Problem Understanding & Product Scope", h2_s),
        Paragraph(
            "Marketing teams regularly allocate influencer budgets using trailing follower counts without reliable estimates "
            "of post-level expected reach, engagement authenticity, topic momentum, or portfolio concentration risk. "
            "CREATORIQ AI transforms a plain-language campaign brief (such as launching a sunscreen brand for 18-25 college students "
            "with INR 10,00,000 for maximum authentic engagement) into an explainable, data-driven, and budget-adjustable creator strategy. "
            "All numerical predictions originate strictly from chronologically trained ML models, statistical estimators, and a Mixed-Integer "
            "Linear Programming (MILP) solver—never from ungrounded LLM guesses.",
            body_s,
        ),

        Paragraph("2. Solution Architecture", h2_s),
        Paragraph(
            "The system consists of a Next.js 16 / TypeScript / Tailwind CSS / Recharts SaaS frontend connected via REST APIs to a Python FastAPI "
            "backend, SQLite/PostgreSQL (Supabase-ready with Row-Level Security) persistence, and joblib-serialized Scikit-learn/XGBoost pipelines. "
            "Natural-language constraint parsing runs through google-genai (gemini-helium) structured Pydantic schemas when GEMINI_API_KEY is supplied, "
            "and degrades transparently to a deterministic NLP parser otherwise. Three specialist agents—Trend Scout, Influencer Intel, and Campaign Auditor—"
            "feed a SciPy HiGHS MILP budget optimizer that enforces spend limits and anti-concentration caps.",
            body_s,
        ),

        Paragraph("3. Data Sources, Preprocessing & Anonymization", h2_s),
        Paragraph(
            f"All training and inference use legally accessible public datasets with zero scraping: "
            f"(a) datasnaek/youtube-new (CC0 Public Domain: IN, US, GB historical trending posts 2017-2018), "
            f"(b) rsrishav/youtube-trending-video-dataset (CC0 Public Domain: IN trending posts 2020), and "
            f"(c) Dexfluence Indian Creator Index (CC-BY-4.0: Q2 2026 Indian INR rate cards, tier engagement benchmarks, and top 5,000 public creator records). "
            f"Deduplicating daily snapshots to mature per-video totals yields {ds['total_dedup_posts']:,} unique posts across {ds['total_creators']:,} creators "
            f"({manifest['counts']['creators_with_5plus_posts']:,} with >=5 posts; {manifest['counts']['creators_with_10plus_posts']:,} with >=10 posts). "
            f"Raw channel titles and video IDs are stripped and replaced with region-indexed anonymized identifiers (e.g., CR-IN-0001).",
            body_s,
        ),

        Paragraph("4. ML Methodology & Leakage Prevention", h2_s),
        Paragraph(
            f"To prevent target leakage, posts are sorted strictly chronologically by publish_dt. Every historical feature for post t "
            f"(exponentially weighted moving average of prior log-views, 3-post recent average, lifetime median/std, cross-post linear slope, "
            f"posting cadence gap, historical max/median spike ratio, and mean engagement rate) is computed exclusively from posts strictly earlier than t. "
            f"Eligible multi-post records ({ds['eligible_sequential_posts']:,} posts with >=2 prior uploads) are split strictly by time into "
            f"Train ({splits['train_count']:,}: {splits['train_period']}), Conformal Calibration ({splits['calibration_count']:,}: {splits['calibration_period']}), "
            f"and Future Held-Out Test ({splits['test_count']:,}: {splits['test_period']}). Model selection occurs strictly on Calibration RMSE.",
            body_s,
        ),

        Paragraph("5. Model Evaluation (Four Official EnCode Validation Checks)", h2_s),
    ]

    # Evaluation Table
    m_rows = [
        ["Model / Baseline", "Test Log-RMSE", "Test Log-MAE", "R2 (Log)", "Median APE"],
        ["XGBoost Regressor (Primary)", str(c1["models"]["XGBoost Regressor"]["log_rmse"]), str(c1["models"]["XGBoost Regressor"]["log_mae"]), str(c1["models"]["XGBoost Regressor"]["r2_log"]), f"{c1['models']['XGBoost Regressor']['median_ape_pct']}%"],
        ["Ridge Regression", str(c1["models"]["Ridge Regression"]["log_rmse"]), str(c1["models"]["Ridge Regression"]["log_mae"]), str(c1["models"]["Ridge Regression"]["r2_log"]), f"{c1['models']['Ridge Regression']['median_ape_pct']}%"],
        ["HistGradientBoosting", str(c1["models"]["HistGradientBoosting"]["log_rmse"]), str(c1["models"]["HistGradientBoosting"]["log_mae"]), str(c1["models"]["HistGradientBoosting"]["r2_log"]), f"{c1['models']['HistGradientBoosting']['median_ape_pct']}%"],
        ["Random Forest", str(c1["models"]["Random Forest"]["log_rmse"]), str(c1["models"]["Random Forest"]["log_mae"]), str(c1["models"]["Random Forest"]["r2_log"]), f"{c1['models']['Random Forest']['median_ape_pct']}%"],
        ["Creator Recent-3 Avg Baseline", str(c2["creator_recent_average"]["log_rmse"]), str(c2["creator_recent_average"]["log_mae"]), "—", f"{c2['creator_recent_average']['median_ape_pct']}%"],
        ["LLM Niche Prompt Proxy", str(c2["llm_baseline"]["metrics"]["log_rmse"]), str(c2["llm_baseline"]["metrics"]["log_mae"]), "—", f"{c2['llm_baseline']['metrics']['median_ape_pct']}%"],
    ]
    eval_tbl = Table(m_rows, colWidths=[56 * mm, 30 * mm, 30 * mm, 26 * mm, 30 * mm])
    eval_tbl.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#0f172a")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTSIZE", (0, 0), (-1, -1), 7.8),
                ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#cbd5e1")),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#f8fafc")]),
                ("PADDING", (0, 0), (-1, -1), 3.5),
            ]
        )
    )
    story.append(eval_tbl)
    story.append(Spacer(1, 5))
    story.append(Image(chart1_buf, width=148 * mm, height=62 * mm))

    story.append(Paragraph(
        f"<b>Check 3 (Conformal Interval Calibration):</b> Using Conformalized Quantile Regression (CQR) calibrated on the chronological validation split, "
        f"empirical test coverage achieves <b>{c3['overall']['empirical_coverage_80_pct']}%</b> (80% target) and "
        f"<b>{c3['overall']['empirical_coverage_90_pct']}%</b> (90% target) across unseen future posts. "
        f"By history depth: 2-4 prior posts ({c3['by_history_depth'][0]['empirical_80_pct']}%), 5-9 prior posts ({c3['by_history_depth'][1]['empirical_80_pct']}%), "
        f"10+ prior posts ({c3['by_history_depth'][2]['empirical_80_pct']}%).",
        body_s,
    ))

    story.append(Paragraph("6. Multi-Agent Coordination & Conflict Arbitration", h2_s))
    story.append(Paragraph(
        f"Trend Scout applies damped Holt linear forecasting over monthly niche engagement series paired with India Q2 2026 QoQ benchmarks. "
        f"Campaign Auditor runs a 220-tree Isolation Forest and niche peer z-scores, flagging {auditor_sum['distribution'].get('HIGH_RISK_SIGNAL', 0)} high-risk signals, "
        f"{auditor_sum['distribution'].get('ELEVATED_RISK_SIGNAL', 0)} elevated-risk signals, {auditor_sum['distribution'].get('LOW_RISK', 0)} low-risk profiles, "
        f"and {auditor_sum['distribution'].get('INSUFFICIENT_EVIDENCE', 0)} insufficient-evidence creators (<4 posts). When Influencer Intel predicts high reach "
        f"on a flagged channel, the orchestrator logs the conflict, excludes or discounts the risk-flagged creator in MILP utility, and explains the trade-off.",
        body_s,
    ))

    story.append(Paragraph("7. Budget Optimization Results (Check 4 Benchmark)", h2_s))
    story.append(Paragraph(
        f"Under an identical <b>INR 10,00,000</b> budget and Dexfluence-grounded simulated INR pricing, CREATORIQ's MILP optimizer selects "
        f"<b>{b10['creatoriq_optimized']['creators']}</b> creators (spend Rs. {b10['creatoriq_optimized']['total_spend_inr']:,}) delivering "
        f"<b>{b10['creatoriq_optimized']['expected_authentic_engagements']:,}</b> expected authentic engagements vs "
        f"<b>{b10['most_followed_baseline']['expected_authentic_engagements']:,}</b> for Most-Followed selection "
        f"(<b>{b10['authentic_engagement_lift_pct']:+.1f}%</b> lift). Under a revised <b>INR 6,00,000</b> budget, MILP selects "
        f"<b>{b6['creatoriq_optimized']['creators']}</b> creators delivering <b>{b6['creatoriq_optimized']['expected_authentic_engagements']:,}</b> "
        f"authentic engagements (<b>{b6['authentic_engagement_lift_pct']:+.1f}%</b> vs Most-Followed).",
        body_s,
    ))
    story.append(Image(chart2_buf, width=148 * mm, height=62 * mm))

    story.append(Paragraph("8. Limitations & Responsible AI Safeguards", h2_s))
    story.append(Paragraph(
        "1) Trending Selection Bias: public YouTube trending datasets capture high-performing uploads rather than median non-trending videos. "
        "2) Simulated Commercial Figures: private sponsorship contracts are unavailable, so INR fees and unmatched channel follower proxies are "
        "explicitly simulated from Dexfluence Q2 2026 benchmarks (CC-BY-4.0) and clearly labeled in every screen and export. "
        "3) Non-Accusatory Risk Framing: Isolation Forest flags represent statistical anomalies for human due diligence, never proof of fraud. "
        "4) Optional Live LLM: without GEMINI_API_KEY, NLU and baseline comparisons execute transparently via deterministic fallback.",
        body_s,
    ))

    page_count_holder = {"pages": 0}

    def track_page(canvas, doc_obj):
        page_count_holder["pages"] = max(page_count_holder["pages"], doc_obj.page)

    doc.build(story, onFirstPage=track_page, onLaterPages=track_page)
    pages = page_count_holder["pages"]
    print(f"[done] Generated {OUT_PDF} ({pages} pages)")
    assert pages <= 5, f"Report exceeded 5 pages ({pages} pages)!"
    return pages


if __name__ == "__main__":
    generate_pdf_report()
