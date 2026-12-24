"use client";

import { ArrowRight, BrainCircuit, CheckCircle2, PieChart, ShieldCheck, Sparkles, TrendingUp, Users } from "lucide-react";
import { formatCountCompact, formatINR } from "@/lib/formatters";
import type { CampaignHistorySummary, CampaignPlan } from "@/lib/types";
import type { WorkspaceTabId } from "./SidebarNav";

interface DashboardViewProps {
  activePlan: CampaignPlan | null;
  healthInfo: {
    total_creators_loaded: number;
    total_dedup_posts: number;
    primary_ml_model: string;
    database_backend: string;
  } | null;
  history: CampaignHistorySummary[];
  onNavigate: (tab: WorkspaceTabId) => void;
  onQuickGenerateSample: () => void;
}

export function DashboardView({ activePlan, healthInfo, history, onNavigate, onQuickGenerateSample }: DashboardViewProps) {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Executive Intelligence Dashboard</h1>
          <p className="text-sm text-muted mt-0.5">
            Live multi-agent campaign status, ML catalog coverage, and active budget utilization.
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={onQuickGenerateSample}
            className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:opacity-95 cursor-pointer"
          >
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            <span>Run Sunscreen ₹10L Demo Plan</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate("workspace")}
            className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2 text-sm font-semibold hover:border-blue-500/60 cursor-pointer"
          >
            <span>Open Command Center</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Top KPI Grid */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="surface-card p-5 space-y-1.5">
          <div className="flex items-center justify-between text-xs font-semibold text-muted">
            <span>Indexed Historical Posts</span>
            <Users className="h-4 w-4 text-blue-500" aria-hidden="true" />
          </div>
          <p className="text-2xl font-extrabold font-mono">
            {healthInfo ? healthInfo.total_dedup_posts.toLocaleString("en-IN") : "27,823"}
          </p>
          <p className="text-xs text-muted">
            Across {healthInfo ? healthInfo.total_creators_loaded.toLocaleString("en-IN") : "5,073"} anonymized creators
          </p>
        </div>

        <div className="surface-card p-5 space-y-1.5">
          <div className="flex items-center justify-between text-xs font-semibold text-muted">
            <span>Active ML Predictor</span>
            <BrainCircuit className="h-4 w-4 text-violet-500" aria-hidden="true" />
          </div>
          <p className="text-xl font-extrabold">{healthInfo ? healthInfo.primary_ml_model : "Loading..."}</p>
          <p className="text-xs text-muted">Chronological split + 80%/90% CQR intervals</p>
        </div>

        <div className="surface-card p-5 space-y-1.5">
          <div className="flex items-center justify-between text-xs font-semibold text-muted">
            <span>Active Campaign Budget</span>
            <PieChart className="h-4 w-4 text-emerald-500" aria-hidden="true" />
          </div>
          <p className="text-2xl font-extrabold font-mono">
            {activePlan ? formatINR(activePlan.total_allocated_inr) : "No active plan"}
          </p>
          <p className="text-xs text-muted">
            {activePlan
              ? `${activePlan.budget_utilization_pct}% of ${formatINR(activePlan.total_budget_inr)} utilized (${activePlan.selected_creators.length} creators)`
              : "Launch a brief in Campaign Workspace"}
          </p>
        </div>

        <div className="surface-card p-5 space-y-1.5">
          <div className="flex items-center justify-between text-xs font-semibold text-muted">
            <span>Expected Authentic Lift</span>
            <TrendingUp className="h-4 w-4 text-blue-500" aria-hidden="true" />
          </div>
          <p className="text-2xl font-extrabold font-mono text-emerald-500">
            {activePlan ? `+${activePlan.authentic_engagement_lift_vs_most_followed_pct}%` : "—"}
          </p>
          <p className="text-xs text-muted">
            {activePlan
              ? `${formatCountCompact(activePlan.expected_engagements_median)} est. engagements vs Most-Followed`
              : "Compare vs Most-Followed after plan run"}
          </p>
        </div>
      </div>

      {/* Active Plan Snapshot or Quick Start */}
      {activePlan ? (
        <div className="surface-card p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-bold">{activePlan.constraints.campaign_title}</h2>
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/35 bg-emerald-500/12 px-2.5 py-0.5 text-xs font-semibold text-emerald-600 dark:text-emerald-300">
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{activePlan.status.toUpperCase()} v{activePlan.revision_number}</span>
                </span>
              </div>
              <p className="text-sm text-muted mt-1">{activePlan.executive_summary}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onNavigate("recommendations")}
                className="min-h-10 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500 cursor-pointer"
              >
                Inspect Creators ({activePlan.selected_creators.length})
              </button>
              <button
                type="button"
                onClick={() => onNavigate("optimizer")}
                className="min-h-10 rounded-xl border border-[var(--border-subtle)] px-4 py-2 text-xs font-semibold hover:border-violet-500/60 cursor-pointer"
              >
                Adjust Budget (₹10L → ₹6L)
              </button>
            </div>
          </div>

          <div className="grid gap-3 md:grid-cols-3">
            {activePlan.agent_traces.map((trace) => (
              <div key={trace.agent_name} className="surface-elevated p-4 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold">{trace.agent_name}</span>
                  <span className="text-[11px] font-mono text-muted">{trace.duration_ms}ms</span>
                </div>
                <p className="text-xs text-muted">{trace.summary}</p>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="surface-card p-8 text-center space-y-4">
          <ShieldCheck className="mx-auto h-10 w-10 text-blue-500" aria-hidden="true" />
          <h2 className="text-lg font-bold">Ready to Plan Your Next Creator Campaign</h2>
          <p className="mx-auto max-w-xl text-sm text-muted">
            Enter a natural-language objective in the AI Campaign Command Center or click &ldquo;Run Sunscreen ₹10L Demo Plan&rdquo;
            to orchestrate all three specialist agents and the MILP budget optimizer.
          </p>
        </div>
      )}

      {/* Recent Saved History */}
      <div className="surface-card p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold">Saved Campaigns ({history.length})</h2>
          <button
            type="button"
            onClick={() => onNavigate("history")}
            className="text-xs font-semibold text-blue-500 hover:underline cursor-pointer"
          >
            View All History →
          </button>
        </div>
        {history.length === 0 ? (
          <p className="text-sm text-muted">No saved campaigns yet. Generate a plan to persist it automatically.</p>
        ) : (
          <div className="grid gap-3 md:grid-cols-3">
            {history.slice(0, 3).map((item) => (
              <div key={item.id} className="surface-elevated p-4 space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono text-muted">{item.id}</span>
                  <span className="font-semibold uppercase text-blue-500">{item.status}</span>
                </div>
                <p className="font-bold text-sm truncate">{item.title}</p>
                <p className="text-xs text-muted">
                  {formatINR(item.allocated_inr)} / {formatINR(item.budget_inr)} · {item.selected_creator_count} creators
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
