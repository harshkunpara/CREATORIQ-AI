"""
Dynamic PDF & CSV Campaign Export Service (CREATORIQ AI).
Generates real, downloadable executive PDF briefs (ReportLab) and CSV creator allocations
from live campaign plan objects.
"""

from __future__ import annotations

import csv
import io
from typing import Any

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle


def format_inr(amount: int | float) -> str:
    val = int(round(amount))
    s = str(abs(val))
    if len(s) <= 3:
        res = s
    else:
        last3 = s[-3:]
        rest = s[:-3]
        groups = []
        while len(rest) > 2:
            groups.insert(0, rest[-2:])
            rest = rest[:-2]
        if rest:
            groups.insert(0, rest)
        res = ",".join(groups) + "," + last3
    return ("-Rs. " if val < 0 else "Rs. ") + res


def generate_campaign_csv(plan: dict[str, Any]) -> bytes:
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(
        [
            "creator_id",
            "display_label",
            "region",
            "primary_niche",
            "tier",
            "deliverables",
            "allocated_inr",
            "budget_share_pct",
            "predicted_views_low80",
            "predicted_views_median",
            "predicted_views_high80",
            "predicted_engagements_median",
            "predicted_engagement_rate_pct",
            "model_confidence_tier",
            "data_quality_tier",
            "auditor_risk_label",
            "selection_reasoning",
        ]
    )
    for c in plan.get("selected_creators", []):
        writer.writerow(
            [
                c["creator_id"],
                c["display_label"],
                c["region"],
                c["primary_niche"],
                c["tier"],
                c["deliverables"],
                c["allocated_inr"],
                c["budget_share_pct"],
                c["predicted_views_low80"],
                c["predicted_views_median"],
                c["predicted_views_high80"],
                c["predicted_engagements_median"],
                c["predicted_engagement_rate_pct"],
                c["model_confidence_tier"],
                c["data_quality_tier"],
                c["auditor_risk_label"],
                c["selection_reasoning"],
            ]
        )
    return buf.getvalue().encode("utf-8")


def generate_campaign_pdf(plan: dict[str, Any]) -> bytes:
    buf = io.BytesIO()
    doc = SimpleDocTemplate(
        buf,
        pagesize=A4,
        leftMargin=16 * mm,
        rightMargin=16 * mm,
        topMargin=16 * mm,
        bottomMargin=16 * mm,
    )
    styles = getSampleStyleSheet()
    title_style = ParagraphStyle(
        "TitleCustom",
        parent=styles["Heading1"],
        fontSize=17,
        textColor=colors.HexColor("#0f172a"),
        spaceAfter=4,
    )
    h2_style = ParagraphStyle(
        "H2Custom",
        parent=styles["Heading2"],
        fontSize=12,
        textColor=colors.HexColor("#1d4ed8"),
        spaceBefore=10,
        spaceAfter=4,
    )
    body_style = ParagraphStyle(
        "BodyCustom",
        parent=styles["Normal"],
        fontSize=9.2,
        leading=13,
        textColor=colors.HexColor("#1e293b"),
    )

    constraints = plan.get("constraints", {})
    story = [
        Paragraph(f"CREATORIQ AI — Campaign Intelligence Plan", title_style),
        Paragraph(
            f"<b>Campaign:</b> {constraints.get('campaign_title', 'Campaign Plan')} &nbsp;|&nbsp; "
            f"<b>Status:</b> {str(plan.get('status', 'draft')).upper()} &nbsp;|&nbsp; "
            f"<b>Revision:</b> v{plan.get('revision_number', 1)}",
            body_style,
        ),
        Spacer(1, 6),
        Paragraph(plan.get("executive_summary", ""), body_style),
        Paragraph("Portfolio KPI Summary", h2_style),
    ]

    kpi_data = [
        ["Budget", "Allocated", "Selected Creators", "Expected Views (80% Band)", "Expected Engagements"],
        [
            format_inr(plan.get("total_budget_inr", 0)),
            f"{format_inr(plan.get('total_allocated_inr', 0))} ({plan.get('budget_utilization_pct', 0)}%)",
            str(len(plan.get("selected_creators", []))),
            f"{plan.get('expected_views_median', 0):,} ({plan.get('expected_views_low80', 0):,} - {plan.get('expected_views_high80', 0):,})",
            f"{plan.get('expected_engagements_median', 0):,}",
        ],
    ]
    kpi_table = Table(kpi_data, colWidths=[30 * mm, 38 * mm, 26 * mm, 52 * mm, 32 * mm])
    kpi_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#0f172a")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTSIZE", (0, 0), (-1, -1), 8),
                ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#cbd5e1")),
                ("PADDING", (0, 0), (-1, -1), 5),
            ]
        )
    )
    story.append(kpi_table)

    story.append(Paragraph("Recommended Creator Allocations (Anonymized Identifiers)", h2_style))
    alloc_rows = [["Creator ID", "Niche / Tier", "Qty", "Allocated", "Pred. Views", "Pred. Eng.", "Auditor Signal"]]
    for c in plan.get("selected_creators", []):
        alloc_rows.append(
            [
                c["creator_id"],
                f"{c['primary_niche'][:18]}\n({c['tier']})",
                f"{c['deliverables']}x",
                f"{format_inr(c['allocated_inr'])}\n({c['budget_share_pct']}%)",
                f"{c['predicted_views_median']:,}",
                f"{c['predicted_engagements_median']:,}",
                c["auditor_risk_label"],
            ]
        )
    alloc_table = Table(alloc_rows, colWidths=[25 * mm, 34 * mm, 12 * mm, 29 * mm, 25 * mm, 23 * mm, 30 * mm])
    alloc_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#1e3a8a")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTSIZE", (0, 0), (-1, -1), 7.6),
                ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#cbd5e1")),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#f8fafc")]),
                ("PADDING", (0, 0), (-1, -1), 4),
            ]
        )
    )
    story.append(alloc_table)

    mf = plan.get("vs_most_followed_baseline", {})
    story.append(Paragraph("Baseline Benchmark & Limitations", h2_style))
    story.append(
        Paragraph(
            f"<b>vs. Most-Followed Naive Selection:</b> Under identical budget, Most-Followed picks "
            f"{mf.get('selected_creators', 0)} creator(s) yielding {mf.get('expected_authentic_engagements', 0):,} "
            f"authentic engagements vs {plan.get('creatoriq_portfolio_summary', {}).get('expected_authentic_engagements', 0):,} "
            f"for CreatorIQ AI ({plan.get('authentic_engagement_lift_vs_most_followed_pct', 0):+.1f}% lift).",
            body_style,
        )
    )
    story.append(Spacer(1, 4))
    story.append(Paragraph(f"<i>Disclaimer: {plan.get('commercial_pricing_disclaimer', '')}</i>", body_style))

    doc.build(story)
    return buf.getvalue()
