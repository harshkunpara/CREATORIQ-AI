"use client";

import { useState } from "react";
import { AlertCircle, ArrowUpRight, Ban, Info, Layers, Pin, RefreshCw, ShieldAlert, ListChecks } from "lucide-react";
import { RiskBadge } from "@/components/ui/RiskBadge";
import { Badge, Button, EmptyState, ErrorAlert, SectionHeader, SurfaceCard } from "@/components/ui/SurfaceCard";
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
  risk: { label: "Auditor Risk", cls: "border-rose-200 bg-rose-50 text-rose-700" },
  insufficient_evidence: { label: "Insufficient Evidence", cls: "border-amber-200 bg-amber-50 text-amber-800" },
  budget: { label: "Budget / Cap", cls: "border-indigo-200 bg-indigo-50 text-indigo-700" },
  performance: { label: "Performance ROI", cls: "border-violet-200 bg-violet-50 text-violet-700" },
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
      <EmptyState
        icon={<ListChecks className="h-5 w-5" aria-hidden="true" />}
        title="AI Recommendations"
        description="Generate a campaign plan in the Campaign Workspace to inspect selected creator explainability, confidence decomposition, and rejected alternatives."
        action={
          <Button variant="primary" onClick={() => onNavigate("workspace")}>
            Go to Campaign Workspace
          </Button>
        }
      />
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
      <SectionHeader
        eyebrow="Explainable Creator Picks"
        title="AI Creator Recommendations & Explainability"
        description={`Evidence-backed selection across ${activePlan.selected_creators.length} creators · Simulated commercial pricing explicitly labeled.`}
        action={
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" onClick={() => onNavigate("workspace")}>
              Open Decision Summary
            </Button>
            <Button variant="primary" size="sm" onClick={() => onNavigate("optimizer")}>
              Open Budget Optimizer →
            </Button>
          </div>
        }
      />

      {errorMsg && <ErrorAlert title="Roster Update Error" message={errorMsg} />}

      {/* Selected Creator Cards */}
      <div className="grid gap-5 lg:grid-cols-2">
        {activePlan.selected_creators.map((c: CreatorRecommendationItem) => (
          <SurfaceCard key={c.creator_id} interactive className="flex flex-col justify-between space-y-4">
            <div className="space-y-4">
              {/* Card Header */}
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded-md border border-indigo-200 bg-indigo-50 px-2 py-0.5 font-mono text-xs font-semibold text-indigo-700">
                      {c.creator_id}
                    </span>
                    <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                      {c.tier} · {c.region}
                    </span>
                    <Badge tone="violet">{c.recommendation_strength}</Badge>
                  </div>
                  <h2 className="text-base font-semibold text-slate-900 mt-2">{c.display_label}</h2>
                  <p className="text-xs text-slate-500">
                    {c.primary_niche} · {c.trend_momentum_label}
                  </p>
                </div>
                <RiskBadge label={c.auditor_risk_label} />
              </div>

              {/* Key Quantitative Forecasts + Simulated Commercial Fee vs Allocation */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                <div className="surface-elevated p-3">
                  <span className="text-slate-500 block">Est. Fee (Sim.)</span>
                  <span className="font-semibold font-mono text-sm text-slate-900 mt-0.5 block tabular-nums">
                    {formatINR(c.unit_cost_inr)}
                  </span>
                  <span className="text-[11px] text-slate-500">per 1x post</span>
                </div>
                <div className="surface-elevated p-3">
                  <span className="text-slate-500 block">Allocation ({c.deliverables}x)</span>
                  <span className="font-semibold font-mono text-sm text-indigo-700 mt-0.5 block tabular-nums">
                    {formatINR(c.allocated_inr)}
                  </span>
                  <span className="text-[11px] text-slate-500 tabular-nums">{c.budget_share_pct}% of budget</span>
                </div>
                <div className="surface-elevated p-3">
                  <span className="text-slate-500 block">Pred. Views</span>
                  <span className="font-semibold font-mono text-sm text-slate-900 mt-0.5 block tabular-nums">
                    {formatCountCompact(c.predicted_views_median)}
                  </span>
                  <span className="text-[11px] text-slate-500 tabular-nums">
                    [{formatCountCompact(c.predicted_views_low80)}–{formatCountCompact(c.predicted_views_high80)}]
                  </span>
                </div>
                <div className="surface-elevated p-3">
                  <span className="text-slate-500 block">Pred. Engagements</span>
                  <span className="font-semibold font-mono text-sm text-slate-900 mt-0.5 block tabular-nums">
                    {formatCountCompact(c.predicted_engagements_median)}
                  </span>
                  <span className="text-[11px] text-slate-500 tabular-nums">{c.predicted_engagement_rate_pct}% ER</span>
                </div>
              </div>

              {/* Honest Uncertainty Decomposition */}
              <div className="flex flex-wrap gap-2 text-[11px] text-slate-700">
                <span className="rounded-lg border border-slate-200 bg-white px-2.5 py-1">
                  <strong className="font-semibold text-slate-900">Model Confidence:</strong> {c.model_confidence_tier}
                </span>
                <span className="rounded-lg border border-slate-200 bg-white px-2.5 py-1">
                  <strong className="font-semibold text-slate-900">Data Quality:</strong> {c.data_quality_tier}
                </span>
                <span className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 tabular-nums">
                  <strong className="font-semibold text-slate-900">Auditor Score:</strong> {c.auditor_consistency_score}/100
                </span>
              </div>

              {/* Selection Reasoning & Contribution to Objective */}
              <div className="text-xs space-y-2">
                <div>
                  <p className="font-semibold text-slate-900">Why Selected ({c.influencing_agents.join(" + ")}):</p>
                  <p className="text-slate-600 leading-relaxed mt-0.5">{c.selection_reasoning}</p>
                </div>
                {c.objective_contribution_note && (
                  <div className="rounded-lg border border-indigo-200 bg-indigo-50/50 px-3 py-2">
                    <span className="font-semibold text-indigo-700">Contribution to Objective: </span>
                    <span className="text-slate-700">{c.objective_contribution_note}</span>
                  </div>
                )}
              </div>

              {/* Auditor Signals */}
              {c.auditor_risk_signals.length > 0 && (
                <div className="surface-elevated p-3 text-xs space-y-1">
                  <p className="font-semibold text-slate-900 flex items-center gap-1.5">
                    <ShieldAlert className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                    <span>Campaign Auditor Signals</span>
                  </p>
                  <ul className="text-[11px] text-slate-600 space-y-0.5">
                    {c.auditor_risk_signals.slice(0, 2).map((s, idx) => (
                      <li key={idx}>• {s}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Top Feature Attributions */}
              <div className="space-y-1.5">
                <p className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                  <Layers className="h-3.5 w-3.5 text-indigo-600" aria-hidden="true" />
                  <span>ML Feature Drivers</span>
                </p>
                <div className="space-y-1">
                  {c.top_feature_attributions.slice(0, 3).map((attr) => (
                    <div
                      key={attr.feature}
                      className="flex items-center justify-between gap-2 text-[11px] rounded-lg border border-slate-200/70 bg-slate-50 px-2.5 py-1.5"
                    >
                      <span className="truncate text-slate-700">{attr.label}</span>
                      <span
                        className={`font-mono font-semibold shrink-0 tabular-nums ${
                          attr.impact_direction === "positive"
                            ? "text-emerald-700"
                            : attr.impact_direction === "negative"
                              ? "text-amber-700"
                              : "text-slate-500"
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
              <div className="rounded-xl border border-amber-200 bg-amber-50/40 p-3 text-xs space-y-1">
                <p className="font-semibold flex items-center gap-1.5 text-amber-800">
                  <Info className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />
                  <span>What Could Make This Prediction Wrong</span>
                </p>
                <ul className="text-[11px] text-slate-700 space-y-0.5">
                  {c.what_could_go_wrong.map((w, idx) => (
                    <li key={idx}>• {w}</li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Card Footer Actions */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
              <span className="text-[11px] text-slate-500">{c.cost_basis_note}</span>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleAction(`replace-${c.creator_id}`, () => onExcludeAndRecalculate(c.creator_id, "replace"))}
                  disabled={busyKey !== null}
                  className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-violet-200 bg-violet-50/70 px-2.5 py-1 text-xs font-medium text-violet-700 hover:bg-violet-100/70 cursor-pointer disabled:opacity-50 transition-colors"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{busyKey === `replace-${c.creator_id}` ? "Replacing..." : "Replace"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleAction(`excl-${c.creator_id}`, () => onExcludeAndRecalculate(c.creator_id, "exclude"))}
                  disabled={busyKey !== null}
                  className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-rose-200 bg-rose-50/70 px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-100/70 cursor-pointer disabled:opacity-50 transition-colors"
                >
                  <Ban className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{busyKey === `excl-${c.creator_id}` ? "Excluding..." : "Exclude"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onInspectCreator(c.creator_id)}
                  className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 cursor-pointer transition-colors"
                >
                  <span>Deep Dive</span>
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          </SurfaceCard>
        ))}
      </div>

      {/* Rejected Alternatives Section */}
      {activePlan.rejected_alternatives.length > 0 && (
        <SurfaceCard className="space-y-4">
          <div className="flex items-center gap-2.5">
            <AlertCircle className="h-5 w-5 text-amber-600" aria-hidden="true" />
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Rejected Alternatives &amp; Manual Reconsideration
              </h2>
              <p className="text-xs text-slate-500">
                Every rejection is categorized (Risk, Insufficient Evidence, Budget/Cap, or Performance) with manual reconsideration controls.
              </p>
            </div>
          </div>
          <div className="table-region" tabIndex={0} role="region" aria-label="Rejected creator alternatives">
            <table className="w-full text-left text-xs">
              <thead className="text-slate-600">
                <tr>
                  <th scope="col" className="px-4 py-3 font-semibold">Creator ID</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Category</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Fee / Views</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Risk Signal</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Rejection &amp; Reconsideration Guidance</th>
                  <th scope="col" className="px-4 py-3 font-semibold text-right">Manual Override</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {activePlan.rejected_alternatives.map((rej) => {
                  const cat = rej.rejection_category || "budget";
                  const badge = REJ_CATEGORY_STYLE[cat];
                  const canPin = rej.can_manually_reconsider !== false;
                  return (
                    <tr key={rej.creator_id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="px-4 py-3 font-mono font-semibold">
                        <button
                          type="button"
                          onClick={() => onInspectCreator(rej.creator_id)}
                          className="text-indigo-600 hover:underline cursor-pointer"
                        >
                          {rej.creator_id}
                        </button>
                        <span className="block text-[11px] font-sans font-normal text-slate-500">
                          {rej.primary_niche} ({rej.tier})
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-block rounded-full border px-2.5 py-0.5 text-[11px] font-medium whitespace-nowrap ${badge.cls}`}
                        >
                          {badge.label}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono tabular-nums text-slate-900">
                        {formatINR(rej.unit_cost_inr)}
                        <span className="block text-[11px] text-slate-500">
                          {formatCountCompact(rej.predicted_views_median)} views
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <RiskBadge label={rej.auditor_risk_label} />
                      </td>
                      <td className="px-4 py-3 max-w-md space-y-1">
                        <p className="font-medium text-slate-800">{rej.rejection_reason}</p>
                        <p className="text-[11px] text-slate-500">
                          {rej.reconsideration_note || rej.arbitration_note}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-right">
                        {canPin ? (
                          <button
                            type="button"
                            disabled={busyKey !== null}
                            onClick={() => handleAction(`pin-${rej.creator_id}`, () => onPinAndRecalculate(rej.creator_id))}
                            className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-medium text-indigo-700 hover:bg-indigo-100 cursor-pointer disabled:opacity-50"
                          >
                            <Pin className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{busyKey === `pin-${rej.creator_id}` ? "Pinning..." : "Reconsider & Pin"}</span>
                          </button>
                        ) : (
                          <span className="text-[11px] text-slate-400">Exceeds Budget</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </SurfaceCard>
      )}
    </div>
  );
}
