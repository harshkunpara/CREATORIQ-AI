"use client";

import { Download, FileSpreadsheet, FileText } from "lucide-react";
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
      <div className="surface-card p-8 text-center space-y-3">
        <FileText className="mx-auto h-10 w-10 text-blue-500" aria-hidden="true" />
        <h1 className="text-xl font-bold">Reports &amp; Exports</h1>
        <p className="text-sm text-muted">Generate and save a campaign plan first to export formatted PDF briefs and CSV allocations.</p>
        <button
          type="button"
          onClick={() => onNavigate("workspace")}
          className="min-h-10 rounded-xl bg-blue-600 px-5 py-2 text-sm font-semibold text-white cursor-pointer"
        >
          Go to Campaign Workspace
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Reports &amp; Exports</h1>
        <p className="text-sm text-muted mt-0.5">
          Download executive PDF campaign strategy briefs and structured CSV creator allocations for{" "}
          <span className="font-mono font-semibold">{activePlan.campaign_id}</span>.
        </p>
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        <div className="surface-card p-6 space-y-4">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-blue-500/15 text-blue-500">
              <FileText className="h-6 w-6" aria-hidden="true" />
            </span>
            <div>
              <h2 className="font-bold text-base">Executive Campaign Brief (PDF)</h2>
              <p className="text-xs text-muted">Includes portfolio KPIs, anonymized allocations, risk signals, and baseline comparison.</p>
            </div>
          </div>
          <a
            href={api.pdfExportUrl(activePlan.campaign_id)}
            download={`creatoriq_${activePlan.campaign_id}.pdf`}
            className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-bold text-white hover:bg-blue-500"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>Download Campaign PDF</span>
          </a>
        </div>

        <div className="surface-card p-6 space-y-4">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-500">
              <FileSpreadsheet className="h-6 w-6" aria-hidden="true" />
            </span>
            <div>
              <h2 className="font-bold text-base">Creator Allocation Matrix (CSV)</h2>
              <p className="text-xs text-muted">Spreadsheet-ready export with 80% CQR intervals, INR splits, and reasoning notes.</p>
            </div>
          </div>
          <a
            href={api.csvExportUrl(activePlan.campaign_id)}
            download={`creatoriq_${activePlan.campaign_id}.csv`}
            className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-2 text-sm font-bold hover:border-emerald-500/60"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>Download Creator CSV</span>
          </a>
        </div>
      </div>

      {/* Live Preview Summary */}
      <div className="surface-card p-6 space-y-3 text-xs">
        <h2 className="text-base font-bold">Export Payload Preview ({activePlan.constraints.campaign_title})</h2>
        <p className="text-muted">{activePlan.executive_summary}</p>
        <div className="grid gap-3 sm:grid-cols-4 pt-2">
          <div className="surface-elevated p-3">
            <span className="text-muted block">Total Allocated</span>
            <span className="font-mono font-bold text-sm">{formatINR(activePlan.total_allocated_inr)}</span>
          </div>
          <div className="surface-elevated p-3">
            <span className="text-muted block">Expected Views</span>
            <span className="font-mono font-bold text-sm">{formatCountCompact(activePlan.expected_views_median)}</span>
          </div>
          <div className="surface-elevated p-3">
            <span className="text-muted block">Expected Engagements</span>
            <span className="font-mono font-bold text-sm">{formatCountCompact(activePlan.expected_engagements_median)}</span>
          </div>
          <div className="surface-elevated p-3">
            <span className="text-muted block">Status / Revision</span>
            <span className="font-mono font-bold text-sm uppercase">{activePlan.status} v{activePlan.revision_number}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
