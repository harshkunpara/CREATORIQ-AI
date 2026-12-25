"use client";

import { useState } from "react";
import { ArrowRightLeft, Loader2, PieChart as PieIcon, RefreshCw } from "lucide-react";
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
import { CHART_COLORS, CHART_SERIES_PALETTE, LIGHT_AXIS_TICK, LIGHT_TOOLTIP_STYLE } from "@/components/ui/ChartTheme";
import { RiskBadge } from "@/components/ui/RiskBadge";
import { Badge, Button, EmptyState, ErrorAlert, SectionHeader, SurfaceCard } from "@/components/ui/SurfaceCard";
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
      <EmptyState
        icon={<PieIcon className="h-5 w-5" aria-hidden="true" />}
        title="Constrained Budget Optimizer"
        description="Generate an initial campaign plan in the Campaign Workspace first to simulate budget scenarios (₹10L → ₹6L → custom INR targets)."
        action={
          <Button variant="primary" onClick={() => onNavigate("workspace")}>
            Go to Campaign Workspace
          </Button>
        }
      />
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
      <SectionHeader
        eyebrow="Constrained Portfolio Solver"
        title="Intelligent Budget Optimizer"
        description="Real SciPy HiGHS MILP solver enforcing zero budget overflow, anti-concentration caps, and risk-adjusted authentic ROI."
        badge={
          <Badge tone="indigo">
            v{activePlan.revision_number} · {formatINR(activePlan.total_allocated_inr)} / {formatINR(activePlan.total_budget_inr)}
          </Badge>
        }
      />

      {errorMsg && <ErrorAlert title="Recalculation Failed" message={errorMsg} />}

      {/* Controls Card */}
      <SurfaceCard className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Interactive Budget &amp; Constraint Scenarios</h2>
            <p className="text-xs text-slate-500">
              Test ₹10,00,000 vs ₹6,00,000 or custom INR budgets with live MILP recalculation.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {[
              { label: "₹10,00,000 Initial", val: 1_000_000 },
              { label: "₹6,00,000 Revised", val: 600_000 },
              { label: "₹15,00,000 Scale", val: 1_500_000 },
            ].map((preset) => {
              const active = activePlan.total_budget_inr === preset.val;
              return (
                <button
                  key={preset.val}
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    runRecalc(
                      preset.val,
                      excludedIds,
                      delivOverrides,
                      objective,
                      false,
                      `Set budget to ₹${preset.val.toLocaleString("en-IN")}`
                    )
                  }
                  className={`min-h-9 rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer transition-colors disabled:opacity-50 ${
                    active
                      ? "border-indigo-600 bg-indigo-600 text-white shadow-2xs"
                      : "border-slate-200 bg-slate-50 text-slate-700 hover:border-indigo-300 hover:bg-white"
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-4 items-end">
          <div>
            <label htmlFor="budget-input" className="block text-xs font-medium text-slate-600 mb-1.5">
              Custom Budget (INR ₹): <span className="font-mono font-semibold text-slate-900">{formatINRCompact(budgetInr)}</span>
            </label>
            <input
              id="budget-input"
              type="number"
              min={50000}
              max={50000000}
              step={25000}
              value={budgetInr}
              onChange={(e) => setBudgetInr(Math.max(25000, Number(e.target.value) || 100000))}
              className="saas-input w-full min-h-10 px-3 text-sm font-mono tabular-nums"
            />
          </div>

          <div>
            <label htmlFor="opt-objective" className="block text-xs font-medium text-slate-600 mb-1.5">
              Optimization Objective
            </label>
            <select
              id="opt-objective"
              value={objective}
              onChange={(e) => setObjective(e.target.value as ObjectiveType)}
              className="saas-input w-full min-h-10 px-3 text-sm"
            >
              <option value="engagement">Max Authentic Engagement</option>
              <option value="balanced">Balanced Reach + Engagement</option>
              <option value="reach">Max Views / Reach</option>
            </select>
          </div>

          <div>
            <label htmlFor="opt-risk-tol" className="block text-xs font-medium text-slate-600 mb-1.5">
              Risk Policy (<span className="font-mono">{maxShare}%</span> Cap)
            </label>
            <div className="flex gap-2 items-center">
              <select
                id="opt-risk-tol"
                value={riskTol}
                onChange={(e) => setRiskTol(e.target.value as "strict" | "moderate" | "permissive")}
                className="saas-input w-1/2 min-h-10 px-2 text-xs"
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
                className="w-1/2 min-h-10 cursor-pointer"
              />
            </div>
          </div>

          <Button
            type="button"
            variant="primary"
            size="md"
            disabled={busy}
            onClick={() => runRecalc(budgetInr)}
            className="min-h-10 w-full"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <RefreshCw className="h-4 w-4" aria-hidden="true" />}
            <span>{busy ? "Solving MILP..." : "Recalculate Plan"}</span>
          </Button>
        </div>

        {/* Budget Slider */}
        <div className="space-y-1.5 pt-1">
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
            className="w-full cursor-pointer"
          />
          <div className="flex justify-between text-[11px] font-mono text-slate-500 tabular-nums">
            <span>₹1L</span>
            <span>₹6L</span>
            <span>₹10L</span>
            <span>₹15L</span>
            <span>₹25L</span>
          </div>
        </div>
      </SurfaceCard>

      {/* Live Diff Banner when Recalculated */}
      {lastDiff && (
        <div className="surface-card border-indigo-200 bg-indigo-50/50 p-5 space-y-3">
          <div className="flex items-center gap-2 font-semibold text-sm text-indigo-700">
            <ArrowRightLeft className="h-4 w-4" aria-hidden="true" />
            <span>Plan Recalculation Comparison (Old vs New · Revision v{activePlan.revision_number})</span>
          </div>
          <div className="grid gap-3 sm:grid-cols-4 text-xs">
            <div className="rounded-lg border border-slate-200 bg-white p-3">
              <span className="text-slate-500 block">Budget Change</span>
              <span className="font-mono font-semibold text-sm text-slate-900 tabular-nums">
                {formatINR(lastDiff.previous_budget_inr)} → {formatINR(lastDiff.new_budget_inr)}
              </span>
            </div>
            <div className="rounded-lg border border-slate-200 bg-white p-3">
              <span className="text-slate-500 block">Expected Views Shift</span>
              <span className="font-mono font-semibold text-sm text-slate-900 tabular-nums">
                {lastDiff.views_delta_median >= 0 ? "+" : ""}
                {formatCountCompact(lastDiff.views_delta_median)}
              </span>
            </div>
            <div className="rounded-lg border border-slate-200 bg-white p-3">
              <span className="text-slate-500 block">Expected Eng. Shift</span>
              <span className="font-mono font-semibold text-sm text-slate-900 tabular-nums">
                {lastDiff.engagements_delta_median >= 0 ? "+" : ""}
                {formatCountCompact(lastDiff.engagements_delta_median)}
              </span>
            </div>
            <div className="rounded-lg border border-slate-200 bg-white p-3">
              <span className="text-slate-500 block">Roster Changes</span>
              <span className="font-mono font-semibold text-sm text-slate-900 tabular-nums">
                +{lastDiff.added_creators.length} added / -{lastDiff.removed_creators.length} removed
              </span>
            </div>
          </div>
          <ul className="text-xs text-slate-600 space-y-0.5 pt-1">
            {lastDiff.tradeoff_notes.map((n, i) => (
              <li key={i}>• {n}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Charts */}
      <div className="grid gap-6 lg:grid-cols-12">
        <SurfaceCard className="lg:col-span-7 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-slate-900">
              Creator Budget Distribution ({formatINR(activePlan.total_allocated_inr)})
            </h2>
            <Badge tone="emerald">Remaining: {formatINR(activePlan.remaining_budget_inr)}</Badge>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} layout="vertical" margin={{ left: 12, right: 20, top: 8, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={CHART_COLORS.grid} horizontal={false} />
                <XAxis
                  type="number"
                  tickFormatter={(v) => formatINRCompact(Number(v))}
                  tick={LIGHT_AXIS_TICK}
                  axisLine={{ stroke: CHART_COLORS.grid }}
                />
                <YAxis type="category" dataKey="creator_id" width={92} tick={LIGHT_AXIS_TICK} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={LIGHT_TOOLTIP_STYLE} formatter={(val) => [formatINR(Number(val ?? 0)), "Allocated INR"]} />
                <Bar dataKey="allocated_inr" name="Allocated INR" radius={[0, 6, 6, 0]} maxBarSize={28}>
                  {chartData.map((_, i) => (
                    <Cell key={i} fill={CHART_SERIES_PALETTE[i % CHART_SERIES_PALETTE.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </SurfaceCard>

        <SurfaceCard className="lg:col-span-5 space-y-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">vs. Most-Followed Naive Selection</h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Identical {formatINR(activePlan.total_budget_inr)} budget &amp; rate cards:{" "}
              <strong className="text-emerald-700 font-semibold">
                +{activePlan.authentic_engagement_lift_vs_most_followed_pct}% authentic engagements
              </strong>
            </p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={baselineCompareData} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={CHART_COLORS.grid} vertical={false} />
                <XAxis dataKey="strategy" tick={LIGHT_AXIS_TICK} axisLine={{ stroke: CHART_COLORS.grid }} />
                <YAxis
                  tickFormatter={(v) => formatCountCompact(Number(v))}
                  tick={LIGHT_AXIS_TICK}
                  axisLine={false}
                  tickLine={false}
                  width={55}
                />
                <Tooltip
                  contentStyle={LIGHT_TOOLTIP_STYLE}
                  formatter={(val) => [Number(val ?? 0).toLocaleString("en-IN"), "Authentic Engagements"]}
                />
                <Legend wrapperStyle={{ fontSize: "12px" }} />
                <Bar
                  dataKey="authentic_engagements"
                  name="Authentic Engagements"
                  fill={CHART_COLORS.indigo}
                  radius={[6, 6, 0, 0]}
                  maxBarSize={56}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </SurfaceCard>
      </div>

      {/* Editable Roster Table */}
      <div className="surface-card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-4 border-b border-slate-200 bg-white">
          <h2 className="text-base font-semibold text-slate-900">Editable Portfolio Allocations</h2>
          {excludedIds.length > 0 && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => {
                setExcludedIds([]);
                setDelivOverrides({});
                runRecalc(budgetInr, [], {}, objective, true, "Reset manual creator exclusions");
              }}
            >
              Reset Manual Exclusions ({excludedIds.length})
            </Button>
          )}
        </div>
        <div className="table-region border-0 rounded-none" tabIndex={0} role="region" aria-label="Editable creator budget allocation table">
          <table className="w-full text-left text-xs">
            <thead className="text-slate-600">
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
            <tbody className="divide-y divide-slate-200">
              {activePlan.selected_creators.map((c) => (
                <tr key={c.creator_id} className="hover:bg-slate-50/80 transition-colors">
                  <td className="px-4 py-3 font-mono font-semibold text-slate-900">{c.creator_id}</td>
                  <td className="px-4 py-3 text-slate-700">
                    {c.tier} · {c.primary_niche}
                  </td>
                  <td className="px-4 py-3">
                    <select
                      aria-label={`Deliverables for ${c.creator_id}`}
                      value={delivOverrides[c.creator_id] ?? c.deliverables}
                      onChange={(e) => {
                        const next = { ...delivOverrides, [c.creator_id]: Number(e.target.value) };
                        setDelivOverrides(next);
                        runRecalc(
                          budgetInr,
                          excludedIds,
                          next,
                          objective,
                          false,
                          `Updated ${c.creator_id} deliverables to ${e.target.value}x`
                        );
                      }}
                      className="saas-input px-2 py-1 text-xs font-mono"
                    >
                      <option value={1}>1x Post</option>
                      <option value={2}>2x Posts</option>
                    </select>
                  </td>
                  <td className="px-4 py-3 font-mono font-semibold text-slate-900 tabular-nums">
                    {formatINR(c.allocated_inr)}
                  </td>
                  <td className="px-4 py-3 font-mono text-slate-700 tabular-nums">{c.budget_share_pct}%</td>
                  <td className="px-4 py-3 font-mono text-slate-900 tabular-nums">
                    {formatCountCompact(c.predicted_engagements_median)}
                  </td>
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
                      className="rounded-lg border border-rose-200 bg-rose-50/70 px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-100 cursor-pointer disabled:opacity-50"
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
