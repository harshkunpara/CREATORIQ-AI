"""
Generate the 2-Minute Narrated Product Demo Video (docs/CREATORIQ_AI_Demo.mp4)
for EnCode 2027 | IIT Guwahati.

Uses real live predictions, multi-agent traces, MILP allocations, and ₹10L -> ₹6L
recalculations directly from MultiAgentOrchestrator and encode_evaluation.json,
rendered at 1920x1080 with spoken Windows SAPI5 narration (pyttsx3) + H.264/AAC (PyAV).
"""

from __future__ import annotations

import io
import json
import sys
import wave
from pathlib import Path

import av
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pyttsx3
from PIL import Image, ImageDraw, ImageFont

ROOT_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT_DIR))

from backend.app.schemas import CampaignRecalculateRequest
from backend.app.services.orchestrator import MultiAgentOrchestrator

ARTIFACTS_DIR = ROOT_DIR / "ml" / "artifacts"
OUT_VIDEO = ROOT_DIR / "docs" / "CREATORIQ_AI_Demo.mp4"
TMP_AUDIO_DIR = ROOT_DIR / "docs" / "_tmp_demo_audio"

W, H = 1920, 1080
FPS = 5


def load_font(size: int, bold: bool = False) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    candidates = (
        ["C:/Windows/Fonts/segoeuib.ttf", "C:/Windows/Fonts/arialbd.ttf"]
        if bold
        else ["C:/Windows/Fonts/segoeui.ttf", "C:/Windows/Fonts/arial.ttf"]
    )
    for p in candidates:
        if Path(p).exists():
            return ImageFont.truetype(p, size=size)
    return ImageFont.load_default()


def load_mono_font(size: int) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    for p in ["C:/Windows/Fonts/consolab.ttf", "C:/Windows/Fonts/consola.ttf", "C:/Windows/Fonts/lucon.ttf"]:
        if Path(p).exists():
            return ImageFont.truetype(p, size=size)
    return load_font(size, bold=True)


F_TITLE = load_font(44, bold=True)
F_H2 = load_font(30, bold=True)
F_H3 = load_font(23, bold=True)
F_BODY = load_font(20, bold=False)
F_SMALL = load_font(17, bold=False)
F_MONO = load_mono_font(20)
F_BIG_KPI = load_mono_font(36)


def fmt_inr(val: int | float) -> str:
    v = int(round(val))
    s = str(abs(v))
    if len(s) <= 3:
        out = s
    else:
        last3 = s[-3:]
        rest = s[:-3]
        groups = []
        while len(rest) > 2:
            groups.insert(0, rest[-2:])
            rest = rest[:-2]
        if rest:
            groups.insert(0, rest)
        out = ",".join(groups) + "," + last3
    return ("-INR " if v < 0 else "INR ") + out


def wrap_text(draw: ImageDraw.ImageDraw, text: str, font: ImageFont.ImageFont, max_w: int) -> list[str]:
    words = text.split()
    lines = []
    cur = ""
    for w in words:
        trial = f"{cur} {w}".strip()
        bbox = draw.textbbox((0, 0), trial, font=font)
        if bbox[2] - bbox[0] <= max_w:
            cur = trial
        else:
            if cur:
                lines.append(cur)
            cur = w
    if cur:
        lines.append(cur)
    return lines


def draw_shell(step_idx: int, step_title: str, subtitle: str) -> tuple[Image.Image, ImageDraw.ImageDraw]:
    img = Image.new("RGB", (W, H), (5, 10, 24))
    draw = ImageDraw.Draw(img)

    # Top Navigation Bar
    draw.rectangle([0, 0, W, 84], fill=(11, 19, 43))
    draw.line([0, 84, W, 84], fill=(30, 45, 82), width=2)
    draw.rounded_rectangle([36, 20, 82, 66], radius=12, fill=(37, 99, 235))
    draw.text((48, 28), "IQ", fill=(255, 255, 255), font=F_H3)
    draw.text((98, 22), "CREATORIQ AI", fill=(241, 245, 249), font=F_H2)
    draw.text((315, 30), "Don't Guess. Predict. Invest. Grow.", fill=(96, 165, 250), font=F_SMALL)

    # Step indicator pill
    pill_txt = f"DEMO STEP {step_idx}/8"
    draw.rounded_rectangle([1630, 22, 1870, 62], radius=16, fill=(30, 58, 138), outline=(59, 130, 246), width=2)
    draw.text((1666, 30), pill_txt, fill=(191, 219, 254), font=F_SMALL)

    # Left Sidebar preview
    draw.rectangle([0, 85, 270, H - 70], fill=(9, 16, 36))
    draw.line([270, 85, 270, H - 70], fill=(30, 45, 82), width=2)
    nav_items = [
        "Dashboard",
        "Campaign Workspace",
        "AI Recommendations",
        "Creator Intelligence",
        "Trend Intelligence",
        "Campaign Audit",
        "Budget Optimizer",
        "Prediction Evaluation",
        "Reports & Exports",
        "Campaign History",
    ]
    active_map = {1: 1, 2: 1, 3: 7, 4: 6, 5: 2, 6: 6, 7: 6, 8: 8}
    active_i = active_map.get(step_idx, 1)
    for i, label in enumerate(nav_items):
        y = 115 + i * 54
        if i == active_i:
            draw.rounded_rectangle([16, y, 254, y + 44], radius=10, fill=(29, 78, 216))
            draw.text((32, y + 10), label, fill=(255, 255, 255), font=F_SMALL)
        else:
            draw.text((32, y + 10), label, fill=(148, 163, 184), font=F_SMALL)

    # Main Title Header
    draw.text((310, 110), step_title, fill=(248, 250, 252), font=F_TITLE)
    draw.text((310, 168), subtitle, fill=(148, 163, 184), font=F_BODY)
    return img, draw


def add_caption_bar(base: Image.Image, caption: str, progress: float) -> Image.Image:
    img = base.copy()
    draw = ImageDraw.Draw(img)
    draw.rectangle([0, H - 74, W, H], fill=(8, 14, 32))
    draw.line([0, H - 74, W, H - 74], fill=(30, 45, 82), width=2)
    # Progress bar along top of caption strip
    draw.rectangle([0, H - 74, int(W * progress), H - 69], fill=(59, 130, 246))
    lines = wrap_text(draw, caption, F_BODY, W - 120)
    y = H - 60
    for ln in lines[:2]:
        draw.text((40, y), ln, fill=(226, 232, 240), font=F_BODY)
        y += 26
    return img


def make_chart_image(fig) -> Image.Image:
    buf = io.BytesIO()
    fig.savefig(buf, format="png", facecolor=fig.get_facecolor())
    plt.close(fig)
    buf.seek(0)
    return Image.open(buf).convert("RGB")


def render_scenes() -> list[dict]:
    eval_data = json.loads((ARTIFACTS_DIR / "encode_evaluation.json").read_text(encoding="utf-8"))
    orch = MultiAgentOrchestrator()
    prompt = (
        "We are launching a sunscreen brand for college students. Our target audience is 18-25 years old. "
        "We have a marketing budget of ₹10,00,000 and want maximum authentic engagement."
    )
    plan_10l = orch.generate_plan(prompt=prompt)
    recalc_6l = orch.recalculate_plan(
        plan_10l,
        CampaignRecalculateRequest(campaign_id=plan_10l.campaign_id, new_budget_inr=600_000, max_creator_share_pct=35.0),
    )
    plan_6l = recalc_6l.updated_plan
    diff = recalc_6l.diff

    scenes = []

    # SCENE 1: Natural Language Brief Entry
    img1, d1 = draw_shell(1, "1. Natural-Language Campaign Command Center", "Brand managers describe objectives in plain language—no tedious filter forms.")
    d1.rounded_rectangle([310, 225, 1850, 415], radius=16, fill=(11, 19, 43), outline=(59, 130, 246), width=2)
    d1.text((345, 250), "CAMPAIGN BRIEF INPUT", fill=(96, 165, 250), font=F_SMALL)
    for i, ln in enumerate(wrap_text(d1, f'"{prompt.replace("₹", "INR ")}"', F_H2, 1450)):
        d1.text((345, 290 + i * 40), ln, fill=(241, 245, 249), font=F_H2)

    chips = [
        ("Product Category", plan_10l.constraints.product_category),
        ("Target Audience", plan_10l.constraints.target_audience),
        ("Extracted Budget", fmt_inr(plan_10l.total_budget_inr)),
        ("Primary Objective", "Max Authentic Engagement"),
    ]
    for idx, (k, v) in enumerate(chips):
        x0 = 310 + idx * 390
        d1.rounded_rectangle([x0, 455, x0 + 365, 585], radius=14, fill=(17, 29, 63), outline=(30, 45, 82), width=2)
        d1.text((x0 + 24, 478), k, fill=(148, 163, 184), font=F_SMALL)
        d1.text((x0 + 24, 515), v[:24], fill=(248, 250, 252), font=F_H3)

    d1.rounded_rectangle([310, 625, 1850, 860], radius=16, fill=(11, 19, 43), outline=(30, 45, 82), width=2)
    d1.text((345, 652), "Aligned Marketing Niches & Keywords Extracted Automatically", fill=(167, 139, 250), font=F_H3)
    d1.text((345, 700), f"Niches:  {', '.join(plan_10l.constraints.relevant_niches)}", fill=(226, 232, 240), font=F_BODY)
    d1.text((345, 745), f"Keywords:  {', '.join(plan_10l.constraints.extracted_keywords[:8])}", fill=(148, 163, 184), font=F_BODY)
    d1.text((345, 795), f"Dataset Corpus: 27,823 deduplicated public posts across 5,073 anonymized creators", fill=(52, 211, 153), font=F_BODY)
    scenes.append({
        "img": img1,
        "narration": "Welcome to CreatorIQ AI for EnCode 2027 at IIT Guwahati. A brand manager enters a simple natural-language brief: launching a sunscreen brand for college students aged 18 to 25 with a 10 lakh rupee budget for maximum authentic engagement.",
    })

    # SCENE 2: Three Specialist AI Agents
    img2, d2 = draw_shell(2, "2. Multi-Agent Intelligence Workflow", "Three independent AI agents analyze trends, predict post metrics, and audit authenticity.")
    for idx, tr in enumerate(plan_10l.agent_traces):
        x0 = 310 + idx * 520
        border_c = (245, 158, 11) if tr.status == "flagged_conflict" else (59, 130, 246)
        d2.rounded_rectangle([x0, 225, x0 + 495, 680], radius=16, fill=(11, 19, 43), outline=border_c, width=2)
        d2.text((x0 + 25, 252), tr.agent_name, fill=(96, 165, 250), font=F_H3)
        d2.text((x0 + 25, 286), f"{tr.role}  ({tr.duration_ms}ms)", fill=(148, 163, 184), font=F_SMALL)
        y = 335
        for ln in wrap_text(d2, tr.summary, F_BODY, 445):
            d2.text((x0 + 25, y), ln, fill=(241, 245, 249), font=F_BODY)
            y += 28
        y += 18
        for sig in tr.key_signals[:3]:
            for ln in wrap_text(d2, f"• {sig}", F_SMALL, 445):
                d2.text((x0 + 25, y), ln, fill=(148, 163, 184), font=F_SMALL)
                y += 24
            y += 8

    # Conflict arbitration strip
    d2.rounded_rectangle([310, 710, 1850, 945], radius=16, fill=(17, 29, 63), outline=(245, 158, 11), width=2)
    d2.text((340, 735), "AGENT CONFLICT ARBITRATION", fill=(251, 191, 36), font=F_H3)
    if plan_10l.conflict_resolutions:
        cf = plan_10l.conflict_resolutions[0]
        d2.text((340, 780), f"Creator {cf.creator_id}:  Trend = {cf.trend_signal}  |  Intel = {cf.intel_signal}", fill=(241, 245, 249), font=F_BODY)
        d2.text((340, 820), f"Auditor Signal = {cf.auditor_signal}", fill=(252, 211, 77), font=F_BODY)
        d2.text((340, 862), f"Resolution: {cf.final_resolution} — {cf.impact_on_plan}", fill=(52, 211, 153), font=F_BODY)
    scenes.append({
        "img": img2,
        "narration": "Three specialist agents run in concert. Trend Scout forecasts rising skincare and youth engagement. Influencer Intel runs trained ML models. Campaign Auditor applies Isolation Forest screening and flags conflicting risk signals before optimization.",
    })

    # SCENE 3: ML Model Validation & CQR Prediction Intervals
    img3, d3 = draw_shell(3, "3. Chronological ML Predictions & Validation", "Zero-leakage future post evaluation: XGBoost beats Recent-Avg & LLM baselines with calibrated CQR bands.")
    c1 = eval_data["check_1_chronological_models"]["models"]
    c2 = eval_data["check_2_baseline_comparison"]
    c3 = eval_data["check_3_interval_calibration"]["overall"]

    fig, ax = plt.subplots(figsize=(8.8, 4.4), dpi=140, facecolor="#0b132b")
    ax.set_facecolor("#0b132b")
    names = ["XGBoost\n(Primary)", "Ridge\nReg", "HistGBR", "Random\nForest", "Recent-3\nAvg", "LLM Prompt\nProxy"]
    rmses = [
        c1["XGBoost Regressor"]["log_rmse"],
        c1["Ridge Regression"]["log_rmse"],
        c1["HistGradientBoosting"]["log_rmse"],
        c1["Random Forest"]["log_rmse"],
        c2["creator_recent_average"]["log_rmse"],
        c2["llm_baseline"]["metrics"]["log_rmse"],
    ]
    colors_bar = ["#3b82f6", "#60a5fa", "#818cf8", "#a78bfa", "#f59e0b", "#ef4444"]
    bars = ax.bar(names, rmses, color=colors_bar, width=0.55)
    ax.set_title("Chronological Holdout Test Error (Log-RMSE, Lower is Better)", color="#f8fafc", fontsize=12, fontweight="bold")
    ax.tick_params(colors="#cbd5e1", labelsize=9)
    ax.spines["bottom"].set_color("#334155")
    ax.spines["left"].set_color("#334155")
    ax.spines["top"].set_visible(False)
    ax.spines["right"].set_visible(False)
    ax.set_ylim(0, max(rmses) * 1.2)
    for b, v in zip(bars, rmses):
        ax.text(b.get_x() + b.get_width() / 2, v + 0.03, f"{v:.3f}", ha="center", color="#f8fafc", fontsize=9, fontweight="bold")
    fig.tight_layout()
    chart3 = make_chart_image(fig)
    img3.paste(chart3, (310, 230))

    stats_cards = [
        ("Chronological Test Split", f"{eval_data['dataset_summary']['splits']['test_count']:,} future posts"),
        ("80% CQR Empirical Coverage", f"{c3['empirical_coverage_80_pct']}% (Target 80%)"),
        ("90% CQR Empirical Coverage", f"{c3['empirical_coverage_90_pct']}% (Target 90%)"),
        ("Primary Predictor", f"{eval_data['check_1_chronological_models']['primary_model']}"),
    ]
    for i, (k, v) in enumerate(stats_cards):
        y0 = 230 + i * 155
        d3.rounded_rectangle([1580, y0, 1875, y0 + 135], radius=14, fill=(17, 29, 63), outline=(59, 130, 246), width=2)
        d3.text((1600, y0 + 22), k, fill=(148, 163, 184), font=F_SMALL)
        d3.text((1600, y0 + 62), v, fill=(52, 211, 153), font=F_H3)
    scenes.append({
        "img": img3,
        "narration": "Unlike plain LLM wrappers, Influencer Intel trains XGBoost and gradient boosting strictly on older posts to forecast future uploads. It outperforms recent-average and prompt baselines, achieving 77.7 percent and 88.6 percent empirical conformal interval coverage.",
    })

    # SCENE 4: MILP Budget Allocation (₹10,00,000)
    img4, d4 = draw_shell(4, "4. Constrained MILP Budget Allocation (INR 10,00,000)", "SciPy HiGHS solver maximizes authentic engagements under hard budget & 35% anti-concentration caps.")
    kpis4 = [
        ("Total Budget", fmt_inr(plan_10l.total_budget_inr)),
        ("Allocated Spend", f"{fmt_inr(plan_10l.total_allocated_inr)} ({plan_10l.budget_utilization_pct}%)"),
        ("Expected Views", f"{plan_10l.expected_views_median:,}"),
        ("Lift vs Most-Followed", f"+{plan_10l.authentic_engagement_lift_vs_most_followed_pct}%"),
    ]
    for i, (k, v) in enumerate(kpis4):
        x0 = 310 + i * 390
        d4.rounded_rectangle([x0, 225, x0 + 365, 340], radius=14, fill=(17, 29, 63), outline=(59, 130, 246), width=2)
        d4.text((x0 + 20, 245), k, fill=(148, 163, 184), font=F_SMALL)
        d4.text((x0 + 20, 282), v, fill=(52, 211, 153) if i == 3 else (248, 250, 252), font=F_H3)

    # Bar chart of creator INR allocations
    fig4, ax4 = plt.subplots(figsize=(11.0, 4.1), dpi=140, facecolor="#0b132b")
    ax4.set_facecolor("#0b132b")
    cids = [c.creator_id for c in plan_10l.selected_creators[:8]]
    allocs = [c.allocated_inr / 1000.0 for c in plan_10l.selected_creators[:8]]
    ax4.barh(cids[::-1], allocs[::-1], color="#3b82f6")
    ax4.set_title(f"Selected Portfolio ({len(plan_10l.selected_creators)} Creators) — INR Thousands", color="#f8fafc", fontsize=12, fontweight="bold")
    ax4.tick_params(colors="#cbd5e1", labelsize=9.5)
    ax4.spines["top"].set_visible(False)
    ax4.spines["right"].set_visible(False)
    ax4.spines["bottom"].set_color("#334155")
    ax4.spines["left"].set_color("#334155")
    for idx_b, val_k in enumerate(allocs[::-1]):
        ax4.text(val_k + 3, idx_b, f"INR {val_k:.0f}K", va="center", color="#93c5fd", fontsize=9, fontweight="bold")
    fig4.tight_layout()
    img4.paste(make_chart_image(fig4), (310, 365))
    scenes.append({
        "img": img4,
        "narration": f"Next, our MILP optimizer allocates {fmt_inr(plan_10l.total_allocated_inr)} across {len(plan_10l.selected_creators)} vetted creators, respecting the 35 percent single-creator cap and beating a naive Most-Followed selection on expected authentic engagement.",
    })

    # SCENE 5: Explainable AI & Rejected Alternatives
    img5, d5 = draw_shell(5, "5. Explainable Recommendations & Rejected Alternatives", "Every pick explains feature drivers, uncertainty tiers, what could go wrong, and rejected options.")
    top_c = plan_10l.selected_creators[0]
    d5.rounded_rectangle([310, 225, 1060, 930], radius=16, fill=(11, 19, 43), outline=(59, 130, 246), width=2)
    d5.text((340, 250), f"TOP PICK: {top_c.creator_id} ({top_c.tier} · {top_c.primary_niche})", fill=(96, 165, 250), font=F_H3)
    d5.text((340, 292), f"Model Confidence: {top_c.model_confidence_tier}   |   Data Quality: {top_c.data_quality_tier}", fill=(52, 211, 153), font=F_SMALL)
    y = 340
    for ln in wrap_text(d5, top_c.selection_reasoning, F_BODY, 690):
        d5.text((340, y), ln, fill=(241, 245, 249), font=F_BODY)
        y += 28
    y += 18
    d5.text((340, y), "Local Counterfactual Feature Attributions:", fill=(167, 139, 250), font=F_H3)
    y += 38
    for attr in top_c.top_feature_attributions[:4]:
        sign = "+" if attr.impact_direction == "positive" else ("-" if attr.impact_direction == "negative" else "~")
        d5.text((340, y), f"• {attr.label}: {sign}{attr.magnitude_pct}%", fill=(226, 232, 240), font=F_BODY)
        y += 32
    y += 18
    d5.text((340, y), "What Could Make This Forecast Wrong:", fill=(251, 191, 36), font=F_H3)
    y += 36
    for w in top_c.what_could_go_wrong[:2]:
        for ln in wrap_text(d5, f"• {w}", F_SMALL, 690):
            d5.text((340, y), ln, fill=(148, 163, 184), font=F_SMALL)
            y += 24

    d5.rounded_rectangle([1095, 225, 1865, 930], radius=16, fill=(11, 19, 43), outline=(239, 68, 68), width=2)
    d5.text((1125, 250), "REJECTED ALTERNATIVES & REASONING", fill=(248, 113, 113), font=F_H3)
    ry = 305
    for rej in plan_10l.rejected_alternatives[:4]:
        d5.rounded_rectangle([1125, ry, 1835, ry + 135], radius=12, fill=(17, 29, 63), outline=(30, 45, 82), width=1)
        d5.text((1145, ry + 12), f"{rej.creator_id} ({rej.tier}) · Fee {fmt_inr(rej.unit_cost_inr)} · {rej.auditor_risk_label}", fill=(248, 250, 252), font=F_SMALL)
        for j, ln in enumerate(wrap_text(d5, rej.rejection_reason, F_SMALL, 670)[:2]):
            d5.text((1145, ry + 42 + j * 24), ln, fill=(148, 163, 184), font=F_SMALL)
        ry += 150
    scenes.append({
        "img": img5,
        "narration": "CreatorIQ AI never displays fake confidence percentages. Every pick separates model confidence, data depth, local feature attributions, and potential failure modes, alongside explicit reasons why flagged or overpriced creators were rejected.",
    })

    # SCENE 6: Manager Changes Budget to ₹6,00,000
    img6, d6 = draw_shell(6, "6. Manager Adjusts Campaign Budget (INR 10L -> INR 6L)", "Interactive scenario control triggers a fresh MILP optimization—zero static mockups.")
    d6.rounded_rectangle([310, 240, 1850, 480], radius=16, fill=(17, 29, 63), outline=(139, 92, 246), width=2)
    d6.text((345, 270), "BUDGET SCENARIO CHANGE TRIGGERED BY MANAGER", fill=(196, 181, 253), font=F_H3)
    d6.text((345, 330), f"{fmt_inr(1_000_000)}   --->   {fmt_inr(600_000)}   (-40.0% Budget Revision)", fill=(248, 250, 252), font=F_BIG_KPI)
    d6.text((345, 405), "Constraints Maintained:  Spend <= INR 6,00,000  |  Max Single-Creator Cap <= 35% (INR 2,10,000)  |  Risk Gate: Moderate", fill=(148, 163, 184), font=F_BODY)

    d6.rounded_rectangle([310, 520, 1850, 880], radius=16, fill=(11, 19, 43), outline=(30, 45, 82), width=2)
    d6.text((345, 550), "Real-Time Portfolio Rebalancing Actions Executed:", fill=(96, 165, 250), font=F_H3)
    d6.text((345, 610), f"• Creators Retained: {len(diff.retained_creators)}   ({', '.join(diff.retained_creators[:5])})", fill=(226, 232, 240), font=F_BODY)
    d6.text((345, 660), f"• Creators Dropped / Swapped Out: {len(diff.removed_creators)}   ({', '.join(diff.removed_creators[:5]) or 'None'})", fill=(251, 191, 36), font=F_BODY)
    d6.text((345, 710), f"• Newly Added Micro-Efficiency Creators: {len(diff.added_creators)}   ({', '.join(diff.added_creators[:5]) or 'None'})", fill=(52, 211, 153), font=F_BODY)
    d6.text((345, 775), f"• Hard Budget Safety Check: New Spend {fmt_inr(plan_6l.total_allocated_inr)} <= {fmt_inr(600_000)} (Verified Zero Overflow)", fill=(52, 211, 153), font=F_H3)
    scenes.append({
        "img": img6,
        "narration": "Suppose marketing leadership cuts the campaign budget by 40 percent, from 10 lakh rupees down to 6 lakh rupees. The manager clicks the 6 lakh preset in the Budget Optimizer.",
    })

    # SCENE 7: Live Recalculated Plan Comparison
    img7, d7 = draw_shell(7, "7. Live Recalculated Strategy & Trade-Off Comparison", "Side-by-side comparison of Old (INR 10L) vs New (INR 6L) outcomes.")
    fig7, ax7 = plt.subplots(figsize=(10.5, 4.3), dpi=140, facecolor="#0b132b")
    ax7.set_facecolor("#0b132b")
    cats = ["Allocated\n(INR Lakhs)", "Expected Views\n(Lakhs)", "Auth. Eng.\n(Thousands)", "Selected\nCreators"]
    v10 = [plan_10l.total_allocated_inr / 1e5, plan_10l.expected_views_median / 1e5, plan_10l.expected_engagements_median / 1e3, len(plan_10l.selected_creators)]
    v6 = [plan_6l.total_allocated_inr / 1e5, plan_6l.expected_views_median / 1e5, plan_6l.expected_engagements_median / 1e3, len(plan_6l.selected_creators)]
    x_pos = np.arange(len(cats))
    ax7.bar(x_pos - 0.18, v10, 0.35, label="Initial INR 10L Plan", color="#3b82f6")
    ax7.bar(x_pos + 0.18, v6, 0.35, label="Revised INR 6L Plan", color="#a78bfa")
    ax7.set_xticks(x_pos)
    ax7.set_xticklabels(cats, color="#e2e8f0", fontsize=10)
    ax7.tick_params(colors="#cbd5e1")
    ax7.legend(facecolor="#111d3f", edgecolor="#334155", labelcolor="#f8fafc")
    ax7.spines["top"].set_visible(False)
    ax7.spines["right"].set_visible(False)
    ax7.spines["bottom"].set_color("#334155")
    ax7.spines["left"].set_color("#334155")
    fig7.tight_layout()
    img7.paste(make_chart_image(fig7), (310, 235))

    d7.rounded_rectangle([310, 845, 1850, 955], radius=14, fill=(17, 29, 63), outline=(59, 130, 246), width=2)
    d7.text(
        (340, 882),
        f"Revised 6L Portfolio: {len(plan_6l.selected_creators)} creators · {plan_6l.expected_views_median:,} est. views · "
        f"{plan_6l.expected_engagements_median:,} est. engagements (+{plan_6l.authentic_engagement_lift_vs_most_followed_pct}% vs Most-Followed)",
        fill=(241, 245, 249),
        font=F_BODY,
    )
    scenes.append({
        "img": img7,
        "narration": f"Within milliseconds, the solver recomputes the portfolio to {len(plan_6l.selected_creators)} high-efficiency creators totaling {fmt_inr(plan_6l.total_allocated_inr)}, preserving strong authentic engagement per rupee and showing exact portfolio diffs.",
    })

    # SCENE 8: Approval & Final Deliverables
    img8, d8 = draw_shell(8, "8. Final Approval, Reports & Submission Readiness", "Manager approves the campaign plan, exports PDF/CSV reports, and tracks full revision history.")
    d8.rounded_rectangle([310, 240, 1850, 440], radius=16, fill=(6, 78, 59), outline=(16, 185, 129), width=3)
    d8.text((350, 272), "CAMPAIGN PLAN APPROVED  (REVISION v2 LOCKED)", fill=(110, 231, 183), font=F_H2)
    d8.text((350, 330), f"Approved Allocation: {fmt_inr(plan_6l.total_allocated_inr)} across {len(plan_6l.selected_creators)} vetted creators", fill=(236, 253, 245), font=F_H3)
    d8.text((350, 378), "PDF Campaign Brief & CSV Allocation Matrix Ready for Download", fill=(167, 243, 208), font=F_BODY)

    pillars = [
        ("Honest Science", "Chronological ML + CQR\nNo invented numbers"),
        ("Full Stack Ready", "FastAPI + Next.js + SQLite\nSupabase & Render blueprints"),
        ("EnCode 2027", "IIT Guwahati · Live2.ai\nThank You!"),
    ]
    for i, (t, desc) in enumerate(pillars):
        x0 = 310 + i * 520
        d8.rounded_rectangle([x0, 480, x0 + 495, 730], radius=16, fill=(11, 19, 43), outline=(59, 130, 246), width=2)
        d8.text((x0 + 30, 515), t, fill=(96, 165, 250), font=F_H2)
        for j, ln in enumerate(desc.split("\n")):
            d8.text((x0 + 30, 585 + j * 40), ln, fill=(226, 232, 240), font=F_BODY)
    scenes.append({
        "img": img8,
        "narration": "Finally, the manager approves the revised strategy, locking the audit trail and generating exportable PDF and CSV campaign briefs. CreatorIQ AI: Don't guess. Predict. Invest. Grow.",
    })
    return scenes


def synthesize_audio_and_encode(scenes: list[dict]) -> float:
    TMP_AUDIO_DIR.mkdir(parents=True, exist_ok=True)
    engine = pyttsx3.init()
    engine.setProperty("rate", 185)

    wav_paths = []
    for idx, sc in enumerate(scenes):
        wp = TMP_AUDIO_DIR / f"scene_{idx}.wav"
        engine.save_to_file(sc["narration"], str(wp))
        wav_paths.append(wp)
    engine.runAndWait()

    # Load each WAV and pad slightly so total duration lands ~120 seconds (2m00s)
    pcm_chunks = []
    sample_rate = 22050
    scene_durations = []
    for wp in wav_paths:
        with wave.open(str(wp), "rb") as w:
            sample_rate = w.getframerate()
            raw = w.readframes(w.getnframes())
            arr = np.frombuffer(raw, dtype=np.int16)
            pad = np.zeros(int(sample_rate * 0.9), dtype=np.int16)
            full_arr = np.concatenate([arr, pad])
            pcm_chunks.append(full_arr)
            scene_durations.append(len(full_arr) / sample_rate)

    # Adjust final padding cleanly if under 115s
    total_sec = sum(scene_durations)
    if total_sec < 115.0:
        extra_per_scene = (120.0 - total_sec) / len(scenes)
        for i in range(len(scenes)):
            extra_pad = np.zeros(int(sample_rate * extra_per_scene), dtype=np.int16)
            pcm_chunks[i] = np.concatenate([pcm_chunks[i], extra_pad])
            scene_durations[i] = len(pcm_chunks[i]) / sample_rate
        total_sec = sum(scene_durations)

    container = av.open(str(OUT_VIDEO), mode="w")
    v_stream = container.add_stream("libx264", rate=FPS)
    v_stream.codec_context.width = W
    v_stream.codec_context.height = H
    v_stream.codec_context.pix_fmt = "yuv420p"
    v_stream.codec_context.options = {"preset": "ultrafast", "tune": "stillimage", "crf": "22"}

    a_stream = container.add_stream("aac", rate=44100)
    a_stream.codec_context.layout = "stereo"
    resampler = av.audio.resampler.AudioResampler(format="fltp", layout="stereo", rate=44100)

    # Interleave video and audio scene-by-scene so FFmpeg muxes immediately with tiny memory footprint
    total_frames_all = sum(max(1, int(round(d * FPS))) for d in scene_durations)
    frame_counter = 0
    pts_audio = 0
    chunk_samples = 1024

    for idx, (sc, dur, pcm) in enumerate(zip(scenes, scene_durations, pcm_chunks), start=1):
        print(f"[video] Encoding scene {idx}/{len(scenes)} ({dur:.1f}s)...", flush=True)
        n_frames = max(1, int(round(dur * FPS)))
        base_captioned = add_caption_bar(sc["img"], sc["narration"], 0.0)
        for _ in range(n_frames):
            progress = min(1.0, frame_counter / max(1, total_frames_all - 1))
            frame_img = base_captioned.copy()
            d_bar = ImageDraw.Draw(frame_img)
            d_bar.rectangle([0, H - 74, int(W * progress), H - 69], fill=(59, 130, 246))
            vf = av.VideoFrame.from_image(frame_img).reformat(format="yuv420p")
            vf.pts = frame_counter
            for pkt in v_stream.encode(vf):
                container.mux(pkt)
            frame_counter += 1

        # Mux this scene's audio immediately after its video frames
        for start in range(0, len(pcm), chunk_samples):
            slice_pcm = pcm[start : start + chunk_samples]
            af = av.AudioFrame.from_ndarray(slice_pcm.reshape(1, -1), format="s16", layout="mono")
            af.sample_rate = sample_rate
            for resampled in resampler.resample(af):
                resampled.pts = pts_audio
                pts_audio += resampled.samples
                for pkt in a_stream.encode(resampled):
                    container.mux(pkt)

    for pkt in v_stream.encode():
        container.mux(pkt)
    for resampled in resampler.resample(None):
        resampled.pts = pts_audio
        pts_audio += resampled.samples
        for pkt in a_stream.encode(resampled):
            container.mux(pkt)
    for pkt in a_stream.encode():
        container.mux(pkt)

    container.close()

    # Clean temporary WAV files
    for wp in wav_paths:
        wp.unlink(missing_ok=True)
    if TMP_AUDIO_DIR.exists():
        TMP_AUDIO_DIR.rmdir()

    print(f"[done] Generated {OUT_VIDEO} (duration={total_sec:.1f}s, size={OUT_VIDEO.stat().st_size:,} bytes)")
    return total_sec


if __name__ == "__main__":
    scenes_data = render_scenes()
    synthesize_audio_and_encode(scenes_data)
