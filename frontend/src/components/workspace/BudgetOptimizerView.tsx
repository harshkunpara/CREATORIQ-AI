"use client";

import { useState } from "react";
import { AlertCircle, ArrowRightLeft, Loader2, PieChart as PieIcon, RefreshCw } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { RiskBadge } from "@/components/ui/RiskBadge";
import { formatCountCompact, formatINR, formatINRCompact } from "@/lib/formatters";
import type { CampaignPlan, ObjectiveType, PlanDiffSummary } from "@/lib/types";
import type { WorkspaceTabId } from "./SidebarNav";

interface BudgetOptimizerViewProps {
  activePlan: CampaignPlan | null;
  lastDiff: PlanDiffSummary | null;
  onRecalculate: (payload: {
    new_budget_inr: number;
    objective_type?: ObjectiveType;
    max_creator_share_pct: number;
    risk_tolerance: "strict" | "moderate" | "permissive";
    excluded_creator_ids: string[];
    deliverable_overrides: Record<string, number>;
    reset_exclusions?: boolean;
    manager_instruction?: string;
  }) => Promise<void>;
  onNavigate: (tab: WorkspaceTabId) => void;
}

const BAR_COLORS = ["#3b82f6", "#8b5cf6", "#06b6d4", "#10b981", "#6366f1", "#ec4899", "#f59e0b", "#14b8a6"];

export function BudgetOptimizerView({ activePlan, lastDiff, onRecalculate, onNavigate }: BudgetOptimizerViewProps) {
  const [budgetInr, setBudgetInr] = useState<number>(activePlan?.total_budget_inr || 1_000_000);
  const [maxShare, setMaxShare] = useState<number>(activePlan?.applied_max_creator_share_pct ?? 35);
  const [riskTol, setRiskTol] = useState<"strict" | "moderate" | "permissive">(
    activePlan?.applied_risk_tolerance ?? "moderate"
  );
  const [objective, setObjective] = useState<ObjectiveType>(activePlan?.constraints.objective_type || "engagement");
  const [excludedIds, setExcludedIds] = useState<string[]>(activePlan?.applied_excluded_creator_ids ?? []);
  const [delivOverrides, setDelivOverrides] = useState<Record<string, number>>(
    activePlan?.applied_deliverable_overrides ?? {}
  );
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!activePlan) {
    return (
      <div className="surface-card p-8 text-center space-y-3">
        <PieIcon className="mx-auto h-10 w-10 text-violet-500" aria-hidden="true" />
        <h1 className="text-xl font-bold">Constrained Budget Optimizer</h1>
        <p className="text-sm text-muted">Generate an initial campaign plan first to run live budget scenarios (₹10L → ₹6L → custom).</p>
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

  const runRecalc = async (
    targetBudget = budgetInr,
    nextExcluded = excludedIds,
    nextDeliv = delivOverrides,
    nextObjective = objective,
    resetExclusions = false,
    instructionText?: string
  ) => {
    setErrorMsg(null);
    setBusy(true);
    try {
      await onRecalculate({
        new_budget_inr: targetBudget,
        objective_type: nextObjective,
        max_creator_share_pct: maxShare,
        risk_tolerance: riskTol,
        excluded_creator_ids: nextExcluded,
        deliverable_overrides: nextDeliv,
        reset_exclusions: resetExclusions,
        manager_instruction:
          instructionText || `Optimizer adjustment: ₹${targetBudget.toLocaleString("en-IN")} (${nextObjective})`,
      });
      setBudgetInr(targetBudget);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Budget recalculation failed.");
    } finally {
      setBusy(false);
    }
  };

  const chartData = activePlan.selected_creators.map((c) => ({
    creator_id: c.creator_id,
    allocated_inr: c.allocated_inr,
    share_pct: c.budget_share_pct,
    pred_engagements: c.predicted_engagements_median,
  }));

  const baselineCompareData = [
    {
      strategy: "Most-Followed Naive",
      authentic_engagements: activePlan.vs_most_followed_baseline.expected_authentic_engagements,
      expected_views: activePlan.vs_most_followed_baseline.expected_views,
    },
    {
      strategy: "CreatorIQ MILP",
      authentic_engagements: activePlan.creatoriq_portfolio_summary.expected_authentic_engagements,
      expected_views: activePlan.creatoriq_portfolio_summary.expected_views,
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Intelligent Budget Optimizer</h1>
        <p className="text-sm text-muted mt-0.5">
          Real SciPy HiGHS MILP solver enforcing zero budget overflow, anti-concentration caps, and risk-adjusted authentic ROI.
        </p>
      </div>

      {errorMsg && (
        <div role="alert" className="flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs font-semibold text-rose-500">
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Controls Card */}
      <div className="surface-card p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold">Interactive Budget &amp; Constraint Scenarios</h2>
            <p className="text-xs text-muted">Test ₹10,00,000 vs ₹6,00,000 or custom INR budgets with live MILP recalculation.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {[
              { label: "₹10,00,000 Initial", val: 1_000_000 },
              { label: "₹6,00,000 Revised", val: 600_000 },
              { label: "₹15,00,000 Scale", val: 1_500_000 },
            ].map((preset) => (
              <button
                key={preset.val}
                type="button"
                disabled={busy}
                onClick={() => runRecalc(preset.val, excludedIds, delivOverrides, objective, false, `Set budget to ₹${preset.val.toLocaleString("en-IN")}`)}
                className={`min-h-9 rounded-xl border px-3 py-1.5 text-xs font-semibold cursor-pointer transition-colors ${
                  activePlan.total_budget_inr === preset.val
                    ? "border-blue-500 bg-blue-600 text-white"
                    : "border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-blue-500/60"
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-4 items-end">
          <div>
            <label htmlFor="budget-input" className="block text-xs font-semibold text-muted mb-1">
              Custom Budget (INR ₹): {formatINRCompact(budgetInr)}
            </label>
            <input
              id="budget-input"
              type="number"
              min={50000}
              max={50000000}
              step={25000}
              value={budgetInr}
              onChange={(e) => setBudgetInr(Math.max(25000, Number(e.target.value) || 100000))}
              className="w-full min-h-10 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 text-sm font-mono"
            />
          </div>

          <div>
            <label htmlFor="opt-objective" className="block text-xs font-semibold text-muted mb-1">
              Optimization Objective
            </label>
            <select
              id="opt-objective"
              value={objective}
              onChange={(e) => setObjective(e.target.value as ObjectiveType)}
              className="w-full min-h-10 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 text-sm"
            >
              <option value="engagement">Max Authentic Engagement</option>
              <option value="balanced">Balanced Reach + Engagement</option>
              <option value="reach">Max Views / Reach</option>
            </select>
          </div>

          <div>
            <label htmlFor="opt-risk-tol" className="block text-xs font-semibold text-muted mb-1">
              Risk Policy ({maxShare}% Cap)
            </label>
            <div className="flex gap-2">
              <select
                id="opt-risk-tol"
                value={riskTol}
                onChange={(e) => setRiskTol(e.target.value as "strict" | "moderate" | "permissive")}
                className="w-1/2 min-h-10 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 text-xs"
              >
                <option value="strict">Strict</option>
                <option value="moderate">Moderate</option>
                <option value="permissive">Permissive</option>
              </select>
              <input
                id="opt-cap"
                aria-label="Max creator budget share percent"
                type="range"
                min={20}
                max={100}
                step={5}
                value={maxShare}
                onChange={(e) => setMaxShare(Number(e.target.value))}
                className="w-1/2 min-h-10"
              />
            </div>
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={() => runRecalc(budgetInr)}
            className="min-h-10 inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-4 py-2 text-sm font-bold text-white shadow-md hover:opacity-95 cursor-pointer"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <RefreshCw className="h-4 w-4" aria-hidden="true" />}
            <span>{busy ? "Solving MILP..." : "Recalculate Plan"}</span>
          </button>
        </div>

        {/* Budget Slider */}
        <div>
          <label htmlFor="budget-slider" className="visually-hidden">
            Slide budget in INR
          </label>
          <input
            id="budget-slider"
            type="range"
            min={100000}
            max={2500000}
            step={50000}
            value={Math.min(2500000, budgetInr)}
            onChange={(e) => setBudgetInr(Number(e.target.value))}
            className="w-full"
          />
          <div className="flex justify-between text-[11px] font-mono text-muted">
            <span>₹1L</span>
            <span>₹6L</span>
            <span>₹10L</span>
            <span>₹15L</span>
            <span>₹25L</span>
          </div>
        </div>
      </div>

      {/* Live Diff Banner when Recalculated */}
      {lastDiff && (
        <div className="surface-card border-blue-500/40 bg-blue-500/5 p-5 space-y-2">
          <div className="flex items-center gap-2 font-bold text-sm text-blue-500">
            <ArrowRightLeft className="h-4 w-4" aria-hidden="true" />
            <span>Plan Recalculation Comparison (Old vs New · Revision v{activePlan.revision_number})</span>
          </div>
          <div className="grid gap-3 sm:grid-cols-4 text-xs">
            <div className="surface-elevated p-3">
              <span className="text-muted block">Budget Change</span>
              <span className="font-mono font-bold text-sm">
                {formatINR(lastDiff.previous_budget_inr)} → {formatINR(lastDiff.new_budget_inr)}
              </span>
            </div>
            <div className="surface-elevated p-3">
              <span className="text-muted block">Expected Views Shift</span>
              <span className="font-mono font-bold text-sm">
                {lastDiff.views_delta_median >= 0 ? "+" : ""}
                {formatCountCompact(lastDiff.views_delta_median)}
              </span>
            </div>
            <div className="surface-elevated p-3">
              <span className="text-muted block">Expected Eng. Shift</span>
              <span className="font-mono font-bold text-sm">
                {lastDiff.engagements_delta_median >= 0 ? "+" : ""}
                {formatCountCompact(lastDiff.engagements_delta_median)}
              </span>
            </div>
            <div className="surface-elevated p-3">
              <span className="text-muted block">Roster Changes</span>
              <span className="font-mono font-bold text-sm">
                +{lastDiff.added_creators.length} added / -{lastDiff.removed_creators.length} removed
              </span>
            </div>
          </div>
          <ul className="text-xs text-muted space-y-0.5 pt-1">
            {lastDiff.tradeoff_notes.map((n, i) => (
              <li key={i}>• {n}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Charts */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="surface-card p-6 lg:col-span-7 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold">Creator Budget Distribution ({formatINR(activePlan.total_allocated_inr)})</h2>
            <span className="text-xs font-mono text-emerald-500">
              Remaining: {formatINR(activePlan.remaining_budget_inr)}
            </span>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} layout="vertical" margin={{ left: 12, right: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                <XAxis type="number" tickFormatter={(v) => formatINRCompact(Number(v))} tick={{ fontSize: 11 }} />
                <YAxis type="category" dataKey="creator_id" width={92} tick={{ fontSize: 11 }} />
                <Tooltip formatter={(val) => formatINR(Number(val))} />
                <Bar dataKey="allocated_inr" name="Allocated INR" radius={[0, 6, 6, 0]}>
                  {chartData.map((_, i) => (
                    <Cell key={i} fill={BAR_COLORS[i % BAR_COLORS.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="surface-card p-6 lg:col-span-5 space-y-3">
          <h2 className="text-base font-bold">vs. Most-Followed Naive Selection</h2>
          <p className="text-xs text-muted">
            Identical {formatINR(activePlan.total_budget_inr)} budget &amp; rate cards:{" "}
            <strong className="text-emerald-500">
              +{activePlan.authentic_engagement_lift_vs_most_followed_pct}% authentic engagements
            </strong>
          </p>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={baselineCompareData}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                <XAxis dataKey="strategy" tick={{ fontSize: 11 }} />
                <YAxis tickFormatter={(v) => formatCountCompact(Number(v))} tick={{ fontSize: 11 }} width={55} />
                <Tooltip formatter={(val) => Number(val).toLocaleString("en-IN")} />
                <Legend />
                <Bar dataKey="authentic_engagements" name="Authentic Engagements" fill="#3b82f6" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Editable Roster Table */}
      <div className="surface-card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-4 border-b border-[var(--border-subtle)]">
          <h2 className="text-base font-bold">Editable Portfolio Allocations</h2>
          {excludedIds.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setExcludedIds([]);
                setDelivOverrides({});
                runRecalc(budgetInr, [], {}, objective, true, "Reset manual creator exclusions");
              }}
              className="text-xs font-semibold text-blue-500 hover:underline cursor-pointer"
            >
              Reset Manual Exclusions ({excludedIds.length})
            </button>
          )}
        </div>
        <div className="table-region" tabIndex={0} role="region" aria-label="Editable creator budget allocation table">
          <table className="w-full text-left text-xs">
            <thead className="bg-[var(--bg-elevated)] text-muted">
              <tr>
                <th scope="col" className="px-4 py-3 font-semibold">Creator ID</th>
                <th scope="col" className="px-4 py-3 font-semibold">Tier / Niche</th>
                <th scope="col" className="px-4 py-3 font-semibold">Deliverables</th>
                <th scope="col" className="px-4 py-3 font-semibold">Allocated INR</th>
                <th scope="col" className="px-4 py-3 font-semibold">Share</th>
                <th scope="col" className="px-4 py-3 font-semibold">Pred. Engagements</th>
                <th scope="col" className="px-4 py-3 font-semibold">Auditor</th>
                <th scope="col" className="px-4 py-3 font-semibold text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {activePlan.selected_creators.map((c) => (
                <tr key={c.creator_id}>
                  <td className="px-4 py-3 font-mono font-bold">{c.creator_id}</td>
                  <td className="px-4 py-3">
                    {c.tier} · {c.primary_niche}
                  </td>
                  <td className="px-4 py-3">
                    <select
                      aria-label={`Deliverables for ${c.creator_id}`}
                      value={delivOverrides[c.creator_id] ?? c.deliverables}
                      onChange={(e) => {
                        const next = { ...delivOverrides, [c.creator_id]: Number(e.target.value) };
                        setDelivOverrides(next);
                        runRecalc(budgetInr, excludedIds, next, objective, false, `Updated ${c.creator_id} deliverables to ${e.target.value}x`);
                      }}
                      className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-1 text-xs font-mono"
                    >
                      <option value={1}>1x Post</option>
                      <option value={2}>2x Posts</option>
                    </select>
                  </td>
                  <td className="px-4 py-3 font-mono font-bold">{formatINR(c.allocated_inr)}</td>
                  <td className="px-4 py-3 font-mono">{c.budget_share_pct}%</td>
                  <td className="px-4 py-3 font-mono">{formatCountCompact(c.predicted_engagements_median)}</td>
                  <td className="px-4 py-3">
                    <RiskBadge label={c.auditor_risk_label} />
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        const next = [...new Set([...excludedIds, c.creator_id])];
                        setExcludedIds(next);
                        runRecalc(budgetInr, next, delivOverrides, objective, false, `Exclude ${c.creator_id}`);
                      }}
                      className="rounded-lg border border-rose-500/35 px-2.5 py-1 text-xs font-semibold text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                    >
                      Exclude
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
