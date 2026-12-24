"use client";

import { useState } from "react";
import { AlertCircle, ArrowUpRight, Ban, Info, Layers, Pin, RefreshCw, ShieldAlert } from "lucide-react";
import { RiskBadge } from "@/components/ui/RiskBadge";
import { formatCountCompact, formatINR } from "@/lib/formatters";
import type { CampaignPlan, CreatorRecommendationItem, RejectionCategory } from "@/lib/types";
import type { WorkspaceTabId } from "./SidebarNav";

interface RecommendationsViewProps {
  activePlan: CampaignPlan | null;
  onInspectCreator: (creatorId: string) => void;
  onExcludeAndRecalculate: (creatorId: string, mode?: "exclude" | "replace") => Promise<void>;
  onPinAndRecalculate: (creatorId: string) => Promise<void>;
  onNavigate: (tab: WorkspaceTabId) => void;
}

const REJ_CATEGORY_STYLE: Record<RejectionCategory, { label: string; cls: string }> = {
  risk: { label: "Auditor Risk", cls: "border-rose-500/35 bg-rose-500/10 text-rose-500" },
  insufficient_evidence: { label: "Insufficient Evidence", cls: "border-amber-500/35 bg-amber-500/10 text-amber-600 dark:text-amber-300" },
  budget: { label: "Budget / Cap", cls: "border-blue-500/35 bg-blue-500/10 text-blue-600 dark:text-blue-300" },
  performance: { label: "Performance ROI", cls: "border-violet-500/35 bg-violet-500/10 text-violet-600 dark:text-violet-300" },
};

export function RecommendationsView({
  activePlan,
  onInspectCreator,
  onExcludeAndRecalculate,
  onPinAndRecalculate,
  onNavigate,
}: RecommendationsViewProps) {
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!activePlan) {
    return (
      <div className="surface-card p-8 text-center space-y-3">
        <h1 className="text-xl font-bold">AI Recommendations</h1>
        <p className="text-sm text-muted">Generate a campaign plan in the Campaign Workspace to inspect creator picks and explainability.</p>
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

  const handleAction = async (key: string, fn: () => Promise<void>) => {
    setErrorMsg(null);
    setBusyKey(key);
    try {
      await fn();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to update creator roster.");
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">AI Creator Recommendations &amp; Explainability</h1>
          <p className="text-sm text-muted mt-0.5">
            Evidence-backed selection across {activePlan.selected_creators.length} creators · Fees &amp; unmatched follower tiers transparently simulated.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onNavigate("workspace")}
            className="min-h-10 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2 text-xs font-semibold hover:border-violet-500/60 cursor-pointer"
          >
            Open Decision Summary
          </button>
          <button
            type="button"
            onClick={() => onNavigate("optimizer")}
            className="min-h-10 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2 text-xs font-semibold hover:border-blue-500/60 cursor-pointer"
          >
            Open Budget Optimizer →
          </button>
        </div>
      </div>

      {errorMsg && (
        <div role="alert" className="flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs font-semibold text-rose-500">
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Selected Creator Cards */}
      <div className="grid gap-5 lg:grid-cols-2">
        {activePlan.selected_creators.map((c: CreatorRecommendationItem) => (
          <article key={c.creator_id} className="surface-card p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-bold text-blue-500">{c.creator_id}</span>
                  <span className="rounded-md bg-[var(--bg-elevated)] px-2 py-0.5 text-[11px] font-semibold">
                    {c.tier} · {c.region}
                  </span>
                  <span className="rounded-md border border-violet-500/35 bg-violet-500/12 px-2 py-0.5 text-[11px] font-semibold text-violet-600 dark:text-violet-300">
                    {c.recommendation_strength}
                  </span>
                </div>
                <h2 className="text-base font-bold mt-1">{c.display_label}</h2>
                <p className="text-xs text-muted">{c.primary_niche} · {c.trend_momentum_label}</p>
              </div>
              <RiskBadge label={c.auditor_risk_label} />
            </div>

            {/* Key Quantitative Forecasts + Simulated Commercial Fee vs Allocation */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
              <div className="surface-elevated p-3">
                <span className="text-muted block">Est. Fee (Sim.)</span>
                <span className="font-bold font-mono text-sm mt-0.5 block">{formatINR(c.unit_cost_inr)}</span>
                <span className="text-[11px] text-muted">per 1x post</span>
              </div>
              <div className="surface-elevated p-3">
                <span className="text-muted block">Allocation ({c.deliverables}x)</span>
                <span className="font-bold font-mono text-sm mt-0.5 block">{formatINR(c.allocated_inr)}</span>
                <span className="text-[11px] text-muted">{c.budget_share_pct}% of budget</span>
              </div>
              <div className="surface-elevated p-3">
                <span className="text-muted block">Pred. Views</span>
                <span className="font-bold font-mono text-sm mt-0.5 block">{formatCountCompact(c.predicted_views_median)}</span>
                <span className="text-[11px] text-muted">
                  [{formatCountCompact(c.predicted_views_low80)}–{formatCountCompact(c.predicted_views_high80)}]
                </span>
              </div>
              <div className="surface-elevated p-3">
                <span className="text-muted block">Pred. Engagements</span>
                <span className="font-bold font-mono text-sm mt-0.5 block">{formatCountCompact(c.predicted_engagements_median)}</span>
                <span className="text-[11px] text-muted">{c.predicted_engagement_rate_pct}% ER</span>
              </div>
            </div>

            {/* Honest Uncertainty Decomposition */}
            <div className="flex flex-wrap gap-2 text-[11px]">
              <span className="rounded-lg border border-[var(--border-subtle)] px-2.5 py-1">
                <strong>Model Confidence:</strong> {c.model_confidence_tier}
              </span>
              <span className="rounded-lg border border-[var(--border-subtle)] px-2.5 py-1">
                <strong>Data Quality:</strong> {c.data_quality_tier}
              </span>
              <span className="rounded-lg border border-[var(--border-subtle)] px-2.5 py-1">
                <strong>Auditor Consistency:</strong> {c.auditor_consistency_score}/100
              </span>
            </div>

            {/* Selection Reasoning & Contribution to Objective */}
            <div className="text-xs space-y-2">
              <div>
                <p className="font-semibold">Why Selected ({c.influencing_agents.join(" + ")}):</p>
                <p className="text-muted leading-relaxed">{c.selection_reasoning}</p>
              </div>
              {c.objective_contribution_note && (
                <div className="rounded-lg border border-blue-500/25 bg-blue-500/5 px-3 py-2">
                  <span className="font-semibold text-blue-600 dark:text-blue-300">Contribution to Objective: </span>
                  <span className="text-muted">{c.objective_contribution_note}</span>
                </div>
              )}
            </div>

            {/* Auditor Signals */}
            {c.auditor_risk_signals.length > 0 && (
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 text-xs space-y-1">
                <p className="font-semibold flex items-center gap-1.5">
                  <ShieldAlert className="h-3.5 w-3.5 text-emerald-500" aria-hidden="true" />
                  <span>Campaign Auditor Signals</span>
                </p>
                <ul className="text-[11px] text-muted space-y-0.5">
                  {c.auditor_risk_signals.slice(0, 2).map((s, idx) => (
                    <li key={idx}>• {s}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* Top Feature Attributions */}
            <div className="space-y-1.5">
              <p className="text-xs font-semibold flex items-center gap-1.5">
                <Layers className="h-3.5 w-3.5 text-blue-500" aria-hidden="true" />
                <span>ML Feature Drivers</span>
              </p>
              <div className="space-y-1">
                {c.top_feature_attributions.slice(0, 3).map((attr) => (
                  <div key={attr.feature} className="flex items-center justify-between gap-2 text-[11px] rounded-lg bg-[var(--bg-elevated)] px-2.5 py-1.5">
                    <span className="truncate">{attr.label}</span>
                    <span
                      className={`font-mono font-bold shrink-0 ${
                        attr.impact_direction === "positive"
                          ? "text-emerald-500"
                          : attr.impact_direction === "negative"
                            ? "text-amber-500"
                            : "text-muted"
                      }`}
                    >
                      {attr.impact_direction === "positive" ? "+" : attr.impact_direction === "negative" ? "-" : "~"}
                      {attr.magnitude_pct}%
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* What could make the prediction wrong */}
            <div className="rounded-xl border border-amber-500/25 bg-amber-500/5 p-3 text-xs space-y-1">
              <p className="font-semibold flex items-center gap-1.5 text-amber-600 dark:text-amber-300">
                <Info className="h-3.5 w-3.5" aria-hidden="true" />
                <span>What Could Make This Prediction Wrong</span>
              </p>
              <ul className="text-[11px] text-muted space-y-0.5">
                {c.what_could_go_wrong.map((w, idx) => (
                  <li key={idx}>• {w}</li>
                ))}
              </ul>
            </div>

            {/* Actions */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)]">
              <span className="text-[11px] text-muted">{c.cost_basis_note}</span>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleAction(`replace-${c.creator_id}`, () => onExcludeAndRecalculate(c.creator_id, "replace"))}
                  disabled={busyKey !== null}
                  className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-violet-500/35 px-2.5 py-1 text-xs font-semibold text-violet-600 dark:text-violet-300 hover:bg-violet-500/10 cursor-pointer"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{busyKey === `replace-${c.creator_id}` ? "Replacing..." : "Replace"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleAction(`excl-${c.creator_id}`, () => onExcludeAndRecalculate(c.creator_id, "exclude"))}
                  disabled={busyKey !== null}
                  className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-rose-500/35 px-2.5 py-1 text-xs font-semibold text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                >
                  <Ban className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{busyKey === `excl-${c.creator_id}` ? "Excluding..." : "Exclude"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onInspectCreator(c.creator_id)}
                  className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-blue-600/15 border border-blue-500/35 px-2.5 py-1 text-xs font-semibold text-blue-600 dark:text-blue-300 hover:bg-blue-600/25 cursor-pointer"
                >
                  <span>Deep Dive</span>
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          </article>
        ))}
      </div>

      {/* Rejected Alternatives Section */}
      {activePlan.rejected_alternatives.length > 0 && (
        <div className="surface-card p-6 space-y-4">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-5 w-5 text-amber-500" aria-hidden="true" />
            <div>
              <h2 className="text-lg font-bold">Rejected Alternatives &amp; Manual Reconsideration</h2>
              <p className="text-xs text-muted">
                Every rejection is categorized (Risk, Insufficient Evidence, Budget/Cap, or Performance) with manual reconsideration status.
              </p>
            </div>
          </div>
          <div className="table-region" tabIndex={0} role="region" aria-label="Rejected creator alternatives">
            <table className="w-full text-left text-xs">
              <thead className="bg-[var(--bg-elevated)] text-muted">
                <tr>
                  <th scope="col" className="px-4 py-3 font-semibold">Creator ID</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Category</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Fee / Views</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Risk Signal</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Rejection &amp; Reconsideration Guidance</th>
                  <th scope="col" className="px-4 py-3 font-semibold text-right">Manual Override</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {activePlan.rejected_alternatives.map((rej) => {
                  const cat = rej.rejection_category || "budget";
                  const badge = REJ_CATEGORY_STYLE[cat];
                  const canPin = rej.can_manually_reconsider !== false;
                  return (
                    <tr key={rej.creator_id} className="hover:bg-[var(--bg-elevated)]/40">
                      <td className="px-4 py-3 font-mono font-bold">
                        <button
                          type="button"
                          onClick={() => onInspectCreator(rej.creator_id)}
                          className="text-blue-500 hover:underline cursor-pointer"
                        >
                          {rej.creator_id}
                        </button>
                        <span className="block text-[11px] font-sans font-normal text-muted">
                          {rej.primary_niche} ({rej.tier})
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span className={`inline-block rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${badge.cls}`}>
                          {badge.label}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono">
                        {formatINR(rej.unit_cost_inr)}
                        <span className="block text-[11px] text-muted">{formatCountCompact(rej.predicted_views_median)} views</span>
                      </td>
                      <td className="px-4 py-3">
                        <RiskBadge label={rej.auditor_risk_label} />
                      </td>
                      <td className="px-4 py-3 max-w-md space-y-1">
                        <p className="font-medium">{rej.rejection_reason}</p>
                        <p className="text-[11px] text-muted">
                          {rej.reconsideration_note || rej.arbitration_note}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-right">
                        {canPin ? (
                          <button
                            type="button"
                            disabled={busyKey !== null}
                            onClick={() => handleAction(`pin-${rej.creator_id}`, () => onPinAndRecalculate(rej.creator_id))}
                            className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-blue-500/35 bg-blue-600/12 px-2.5 py-1 text-xs font-semibold text-blue-600 dark:text-blue-300 hover:bg-blue-600/25 cursor-pointer"
                          >
                            <Pin className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{busyKey === `pin-${rej.creator_id}` ? "Pinning..." : "Reconsider & Pin"}</span>
                          </button>
                        ) : (
                          <span className="text-[11px] text-muted">Exceeds Budget</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
