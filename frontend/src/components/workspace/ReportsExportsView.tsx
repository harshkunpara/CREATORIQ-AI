"use client";

import { Download, FileSpreadsheet, FileText } from "lucide-react";
import { Badge, Button, EmptyState, SectionHeader, SurfaceCard } from "@/components/ui/SurfaceCard";
import { api } from "@/lib/api";
import { formatCountCompact, formatINR } from "@/lib/formatters";
import type { CampaignPlan } from "@/lib/types";
import type { WorkspaceTabId } from "./SidebarNav";

export function ReportsExportsView({
  activePlan,
  onNavigate,
}: {
  activePlan: CampaignPlan | null;
  onNavigate: (tab: WorkspaceTabId) => void;
}) {
  if (!activePlan?.campaign_id) {
    return (
      <EmptyState
        icon={<FileText className="h-5 w-5" aria-hidden="true" />}
        title="Reports & Exports"
        description="Generate and save a campaign plan first to export formatted PDF executive briefs and spreadsheet-ready CSV creator allocation matrices."
        action={
          <Button variant="primary" onClick={() => onNavigate("workspace")}>
            Go to Campaign Workspace
          </Button>
        }
      />
    );
  }

  return (
    <div className="space-y-6">
      <SectionHeader
        eyebrow="Export Center"
        title="Reports & Exports"
        description={`Download executive PDF campaign strategy briefs and structured CSV creator allocations for ${activePlan.campaign_id}.`}
        badge={
          <Badge tone={activePlan.status === "approved" ? "emerald" : "indigo"}>
            {activePlan.status.toUpperCase()} · v{activePlan.revision_number}
          </Badge>
        }
      />

      <div className="grid gap-5 md:grid-cols-2">
        <SurfaceCard interactive className="flex flex-col justify-between space-y-5">
          <div className="flex items-start gap-3.5">
            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-indigo-100 bg-indigo-50 text-indigo-600">
              <FileText className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="space-y-1">
              <h2 className="font-semibold text-base text-slate-900">Executive Campaign Brief (PDF)</h2>
              <p className="text-xs text-slate-600 leading-relaxed">
                Formatted stakeholder document with portfolio KPIs, anonymized allocations, risk signals, and baseline lift comparison.
              </p>
            </div>
          </div>
          <a
            href={api.pdfExportUrl(activePlan.campaign_id)}
            download={`creatoriq_${activePlan.campaign_id}.pdf`}
            className="inline-flex min-h-10 w-fit items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-xs hover:bg-indigo-700 transition-colors"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>Download Campaign PDF</span>
          </a>
        </SurfaceCard>

        <SurfaceCard interactive className="flex flex-col justify-between space-y-5">
          <div className="flex items-start gap-3.5">
            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-emerald-100 bg-emerald-50 text-emerald-600">
              <FileSpreadsheet className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="space-y-1">
              <h2 className="font-semibold text-base text-slate-900">Creator Allocation Matrix (CSV)</h2>
              <p className="text-xs text-slate-600 leading-relaxed">
                Spreadsheet-ready matrix containing creator tiers, 80% CQR intervals, INR budget splits, deliverables, and audit notes.
              </p>
            </div>
          </div>
          <a
            href={api.csvExportUrl(activePlan.campaign_id)}
            download={`creatoriq_${activePlan.campaign_id}.csv`}
            className="inline-flex min-h-10 w-fit items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-2xs hover:bg-slate-50 hover:border-slate-300 transition-colors"
          >
            <Download className="h-4 w-4 text-emerald-600" aria-hidden="true" />
            <span>Download Creator CSV</span>
          </a>
        </SurfaceCard>
      </div>

      {/* Live Export Payload Preview */}
      <SurfaceCard className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Export Payload Preview ({activePlan.constraints.campaign_title})
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">{activePlan.executive_summary}</p>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-4 text-xs">
          <div className="surface-elevated p-3.5">
            <span className="text-slate-500 block">Total Allocated</span>
            <span className="font-mono font-semibold text-sm text-slate-900 tabular-nums mt-0.5 block">
              {formatINR(activePlan.total_allocated_inr)}
            </span>
          </div>
          <div className="surface-elevated p-3.5">
            <span className="text-slate-500 block">Expected Views</span>
            <span className="font-mono font-semibold text-sm text-slate-900 tabular-nums mt-0.5 block">
              {formatCountCompact(activePlan.expected_views_median)}
            </span>
          </div>
          <div className="surface-elevated p-3.5">
            <span className="text-slate-500 block">Expected Engagements</span>
            <span className="font-mono font-semibold text-sm text-slate-900 tabular-nums mt-0.5 block">
              {formatCountCompact(activePlan.expected_engagements_median)}
            </span>
          </div>
          <div className="surface-elevated p-3.5">
            <span className="text-slate-500 block">Status / Revision</span>
            <span className="font-mono font-semibold text-sm text-slate-900 uppercase mt-0.5 block">
              {activePlan.status} v{activePlan.revision_number}
            </span>
          </div>
        </div>

        {/* Tabular Creator Preview */}
        <div className="table-region" tabIndex={0} role="region" aria-label="Export creator allocation preview">
          <table className="w-full text-left text-xs">
            <thead className="text-slate-600">
              <tr>
                <th scope="col" className="px-4 py-2.5 font-semibold">Creator ID</th>
                <th scope="col" className="px-4 py-2.5 font-semibold">Niche &amp; Tier</th>
                <th scope="col" className="px-4 py-2.5 font-semibold">Deliverables</th>
                <th scope="col" className="px-4 py-2.5 font-semibold">Allocated INR</th>
                <th scope="col" className="px-4 py-2.5 font-semibold">80% Views CQR</th>
                <th scope="col" className="px-4 py-2.5 font-semibold">Audit Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {activePlan.selected_creators.map((c) => (
                <tr key={c.creator_id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-2.5 font-mono font-semibold text-indigo-700">{c.creator_id}</td>
                  <td className="px-4 py-2.5 text-slate-700">
                    {c.primary_niche} · {c.tier}
                  </td>
                  <td className="px-4 py-2.5 font-mono tabular-nums text-slate-700">{c.deliverables}x</td>
                  <td className="px-4 py-2.5 font-mono font-semibold tabular-nums text-slate-900">
                    {formatINR(c.allocated_inr)}
                  </td>
                  <td className="px-4 py-2.5 font-mono tabular-nums text-slate-600">
                    {formatCountCompact(c.predicted_views_low80)} – {formatCountCompact(c.predicted_views_high80)}
                  </td>
                  <td className="px-4 py-2.5 text-slate-600">{c.auditor_risk_label}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SurfaceCard>
    </div>
  );
}
