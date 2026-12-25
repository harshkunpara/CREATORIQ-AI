"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, BarChart3, CheckCircle2, Database, Layers } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { CHART_COLORS, LIGHT_AXIS_TICK, LIGHT_TOOLTIP_STYLE } from "@/components/ui/ChartTheme";
import { Badge, ErrorAlert, KpiCard, SectionHeader, SkeletonCard, SkeletonTable, SurfaceCard } from "@/components/ui/SurfaceCard";
import { api } from "@/lib/api";
import { formatCountCompact, formatINR } from "@/lib/formatters";

interface ModelMetricsEntry {
  log_rmse: number;
  log_mae: number;
  r2_log: number;
  median_ape_pct: number;
}

interface EvaluationReportPayload {
  dataset_summary?: {
    total_dedup_posts?: number;
    total_creators?: number;
    splits?: {
      train_count?: number;
      calibration_count?: number;
      test_count?: number;
      train_period?: string;
      calibration_period?: string;
      test_period?: string;
    };
  };
  check_1_chronological_models?: {
    primary_model?: string;
    models?: Record<string, ModelMetricsEntry>;
    feature_importance?: Array<{ feature: string; importance: number; std: number }>;
  };
  check_2_baseline_comparison?: {
    primary_ml?: ModelMetricsEntry;
    creator_recent_average?: ModelMetricsEntry;
    llm_baseline?: { mode?: string; note?: string; metrics?: ModelMetricsEntry };
    ml_vs_recent_avg_log_rmse_improvement_pct?: number;
  };
  check_3_interval_calibration?: {
    overall?: { empirical_coverage_80_pct?: number; empirical_coverage_90_pct?: number };
    by_history_depth?: Array<{
      bucket: string;
      sample_count: number;
      empirical_80_pct: number;
      empirical_90_pct: number;
    }>;
  };
  check_4_budget_selection_benchmark?: {
    budget_10_lakh?: {
      creatoriq_optimized?: { creators?: number; total_spend_inr?: number; expected_authentic_engagements?: number };
      most_followed_baseline?: { creators?: number; total_spend_inr?: number; expected_authentic_engagements?: number };
      authentic_engagement_lift_pct?: number;
    };
    budget_6_lakh?: {
      creatoriq_optimized?: { creators?: number; total_spend_inr?: number; expected_authentic_engagements?: number };
      most_followed_baseline?: { creators?: number; total_spend_inr?: number; expected_authentic_engagements?: number };
      authentic_engagement_lift_pct?: number;
    };
    pricing_disclaimer?: string;
  };
  limitations?: string[];
}

export function ModelEvalView() {
  const [payload, setPayload] = useState<{
    evaluation: EvaluationReportPayload;
    dataset_manifest: Record<string, unknown>;
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  useEffect(() => {
    let active = true;
    api
      .getModelEvaluation()
      .then((res) => {
        if (!active) return;
        setPayload(res as { evaluation: EvaluationReportPayload; dataset_manifest: Record<string, unknown> });
        setErrorMsg(null);
      })
      .catch((err) => {
        if (active) setErrorMsg(err instanceof Error ? err.message : "Failed to load ML validation report.");
      });
    return () => {
      active = false;
    };
  }, [reloadNonce]);

  if (errorMsg) {
    return (
      <div className="space-y-6">
        <SectionHeader
          eyebrow="Research Validation"
          title="Model Evaluation & Research Validation"
          description="Chronological EnCode 2027 evaluation across all four verification benchmarks."
        />
        <ErrorAlert title="Model Evaluation Unavailable" message={errorMsg} onRetry={() => setReloadNonce((n) => n + 1)} />
      </div>
    );
  }

  if (!payload) {
    return (
      <div className="space-y-6">
        <SectionHeader
          eyebrow="Research Validation"
          title="Model Evaluation & Research Validation"
          description="Loading EnCode 2027 model validation artifacts..."
        />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <SkeletonCard rows={1} />
          <SkeletonCard rows={1} />
          <SkeletonCard rows={1} />
          <SkeletonCard rows={1} />
        </div>
        <SkeletonTable rows={4} />
      </div>
    );
  }

  const ev = payload.evaluation;
  const ds = ev.dataset_summary || {};
  const splits = ds.splits || {};
  const c1 = ev.check_1_chronological_models || {};
  const c2 = ev.check_2_baseline_comparison || {};
  const c3 = ev.check_3_interval_calibration || {};
  const c4 = ev.check_4_budget_selection_benchmark || {};
  const limitations: string[] = ev.limitations || [];

  const modelRows = Object.entries(c1.models || {}).map(([name, m]) => ({
    name,
    log_rmse: m.log_rmse,
    log_mae: m.log_mae,
    r2_log: m.r2_log,
    median_ape_pct: m.median_ape_pct,
  }));

  const baselineChart = [
    {
      model: c1.primary_model || "Primary ML",
      log_rmse: c2.primary_ml?.log_rmse || 0,
      log_mae: c2.primary_ml?.log_mae || 0,
    },
    {
      model: "Recent-3 Avg Baseline",
      log_rmse: c2.creator_recent_average?.log_rmse || 0,
      log_mae: c2.creator_recent_average?.log_mae || 0,
    },
    {
      model: c2.llm_baseline?.mode === "live_gemini_helium" ? "LLM Zero-Shot (Gemini)" : "LLM Prompt Proxy",
      log_rmse: c2.llm_baseline?.metrics?.log_rmse || 0,
      log_mae: c2.llm_baseline?.metrics?.log_mae || 0,
    },
  ];

  const calibBuckets = c3.by_history_depth || [];
  const featImp = c1.feature_importance || [];

  return (
    <div className="space-y-6">
      <SectionHeader
        eyebrow="Research Validation"
        title="Model Evaluation & Research Validation"
        description="All four official EnCode 2027 checks computed chronologically on real public post data (zero fabricated metrics)."
        badge={<Badge tone="emerald">Zero Data Leakage</Badge>}
      />

      {/* Dataset & Split Summary */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="Deduplicated Posts"
          value={<span className="font-mono">{Number(ds.total_dedup_posts || 0).toLocaleString("en-IN")}</span>}
          sublabel={`${Number(ds.total_creators || 0).toLocaleString("en-IN")} anonymized creators`}
          icon={<Database className="h-4 w-4" />}
          tone="indigo"
        />
        <KpiCard
          label="Train / Cal / Test Split"
          value={<span className="font-mono text-lg">{splits.train_count} / {splits.calibration_count} / {splits.test_count}</span>}
          sublabel={`Test: ${splits.test_period}`}
          icon={<Layers className="h-4 w-4" />}
          tone="violet"
        />
        <KpiCard
          label="Selected Primary Model"
          value={<span className="text-lg">{c1.primary_model}</span>}
          sublabel={`Log RMSE ${c2.primary_ml?.log_rmse} (${(c2.ml_vs_recent_avg_log_rmse_improvement_pct ?? 0) >= 0 ? "+" : ""}${c2.ml_vs_recent_avg_log_rmse_improvement_pct ?? 0}% vs Recent-Avg)`}
          icon={<BarChart3 className="h-4 w-4" />}
          tone="emerald"
        />
        <KpiCard
          label="CQR Empirical Coverage"
          value={<span className="font-mono text-emerald-700">{c3.overall?.empirical_coverage_80_pct}% / {c3.overall?.empirical_coverage_90_pct}%</span>}
          sublabel="Target 80% & 90% future test intervals"
          icon={<CheckCircle2 className="h-4 w-4" />}
          tone="emerald"
        />
      </div>

      {/* Check 1 & 2: Chronological Models & Baselines */}
      <div className="grid gap-6 lg:grid-cols-12">
        <SurfaceCard className="lg:col-span-7 space-y-4">
          <h2 className="text-base font-semibold text-slate-900">
            Check 1: Chronological Model Comparison (Future Test Fold)
          </h2>
          <div className="table-region" tabIndex={0} role="region" aria-label="Chronological model comparison">
            <table className="w-full text-left text-xs">
              <thead className="text-slate-600">
                <tr>
                  <th scope="col" className="px-3.5 py-2.5 font-semibold">Model Family</th>
                  <th scope="col" className="px-3.5 py-2.5 font-semibold">Log RMSE</th>
                  <th scope="col" className="px-3.5 py-2.5 font-semibold">Log MAE</th>
                  <th scope="col" className="px-3.5 py-2.5 font-semibold">R² (Log)</th>
                  <th scope="col" className="px-3.5 py-2.5 font-semibold">Median APE</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {modelRows.map((m) => {
                  const isPrimary = m.name === c1.primary_model;
                  return (
                    <tr key={m.name} className={isPrimary ? "bg-indigo-50/70 font-semibold text-slate-900" : "text-slate-700"}>
                      <td className="px-3.5 py-2.5">
                        <span className="inline-flex items-center gap-2">
                          <span>{m.name}</span>
                          {isPrimary && <Badge tone="indigo">Primary</Badge>}
                        </span>
                      </td>
                      <td className="px-3.5 py-2.5 font-mono tabular-nums">{m.log_rmse}</td>
                      <td className="px-3.5 py-2.5 font-mono tabular-nums">{m.log_mae}</td>
                      <td className="px-3.5 py-2.5 font-mono tabular-nums">{m.r2_log}</td>
                      <td className="px-3.5 py-2.5 font-mono tabular-nums">{m.median_ape_pct}%</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="text-[11px] text-slate-500">
            Train Period: {splits.train_period} · Calibration Period: {splits.calibration_period} · Held-Out Future Test: {splits.test_period}
          </p>
        </SurfaceCard>

        <SurfaceCard className="lg:col-span-5 space-y-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Check 2: vs. Recent-Avg &amp; LLM Baselines</h2>
            <p className="text-xs text-slate-500 mt-0.5">{c2.llm_baseline?.note}</p>
          </div>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={baselineChart} margin={{ top: 8, right: 8, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={CHART_COLORS.grid} vertical={false} />
                <XAxis dataKey="model" tick={{ fontSize: 10, fill: "#64748B" }} axisLine={{ stroke: CHART_COLORS.grid }} />
                <YAxis tick={LIGHT_AXIS_TICK} axisLine={false} tickLine={false} width={40} />
                <Tooltip contentStyle={LIGHT_TOOLTIP_STYLE} />
                <Legend wrapperStyle={{ fontSize: "12px" }} />
                <Bar dataKey="log_rmse" name="Log RMSE (Lower Better)" fill={CHART_COLORS.indigo} radius={[4, 4, 0, 0]} />
                <Bar dataKey="log_mae" name="Log MAE (Lower Better)" fill={CHART_COLORS.violet} radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </SurfaceCard>
      </div>

      {/* Check 3 & 4: Calibration + Selection Benchmark */}
      <div className="grid gap-6 lg:grid-cols-2">
        <SurfaceCard className="space-y-4">
          <h2 className="text-base font-semibold text-slate-900">
            Check 3: Prediction Interval Calibration by Creator History
          </h2>
          <div className="table-region" tabIndex={0} role="region" aria-label="Interval calibration by creator history">
            <table className="w-full text-left text-xs">
              <thead className="text-slate-600">
                <tr>
                  <th scope="col" className="px-4 py-2.5 font-semibold">History Depth</th>
                  <th scope="col" className="px-4 py-2.5 font-semibold">Test Samples</th>
                  <th scope="col" className="px-4 py-2.5 font-semibold">80% Coverage</th>
                  <th scope="col" className="px-4 py-2.5 font-semibold">90% Coverage</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {calibBuckets.map((b) => (
                  <tr key={b.bucket} className="hover:bg-slate-50/70">
                    <td className="px-4 py-2.5 font-semibold text-slate-900">{b.bucket}</td>
                    <td className="px-4 py-2.5 font-mono tabular-nums text-slate-700">{b.sample_count}</td>
                    <td className="px-4 py-2.5 font-mono font-semibold text-emerald-700 tabular-nums">
                      {b.empirical_80_pct}%
                    </td>
                    <td className="px-4 py-2.5 font-mono font-semibold text-indigo-700 tabular-nums">
                      {b.empirical_90_pct}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SurfaceCard>

        <SurfaceCard className="space-y-4">
          <h2 className="text-base font-semibold text-slate-900">
            Check 4: Selection vs. Most-Followed (Identical Budget)
          </h2>
          <div className="grid gap-3 sm:grid-cols-2 text-xs">
            {[
              { label: "₹10,00,000 Budget", data: c4.budget_10_lakh },
              { label: "₹6,00,000 Budget", data: c4.budget_6_lakh },
            ].map((sc) => (
              <div key={sc.label} className="surface-elevated p-4 space-y-2">
                <p className="font-semibold text-sm text-slate-900">{sc.label}</p>
                <p className="text-slate-700 tabular-nums">
                  <span className="text-slate-500">CreatorIQ MILP:</span>{" "}
                  <strong className="font-mono text-emerald-700">
                    {formatCountCompact(sc.data?.creatoriq_optimized?.expected_authentic_engagements || 0)} eng.
                  </strong>{" "}
                  ({sc.data?.creatoriq_optimized?.creators || 0} creators,{" "}
                  {formatINR(sc.data?.creatoriq_optimized?.total_spend_inr || 0)})
                </p>
                <p className="text-slate-700 tabular-nums">
                  <span className="text-slate-500">Most-Followed:</span>{" "}
                  <strong className="font-mono text-slate-900">
                    {formatCountCompact(sc.data?.most_followed_baseline?.expected_authentic_engagements || 0)} eng.
                  </strong>{" "}
                  ({sc.data?.most_followed_baseline?.creators || 0} creators,{" "}
                  {formatINR(sc.data?.most_followed_baseline?.total_spend_inr || 0)})
                </p>
                <p className="font-semibold text-indigo-700 pt-1.5 border-t border-slate-200 tabular-nums">
                  Authentic Engagement Lift: +{sc.data?.authentic_engagement_lift_pct || 0}%
                </p>
              </div>
            ))}
          </div>
          <p className="text-[11px] text-slate-500">{c4.pricing_disclaimer}</p>
        </SurfaceCard>
      </div>

      {/* Feature Importance + Limitations */}
      <div className="grid gap-6 lg:grid-cols-2">
        <SurfaceCard className="space-y-3.5">
          <h2 className="text-base font-semibold text-slate-900">
            Top Permutation Feature Importances (Calibration Fold)
          </h2>
          <div className="space-y-2.5">
            {featImp.slice(0, 8).map((f) => (
              <div key={f.feature} className="space-y-1 text-xs">
                <div className="flex justify-between font-mono text-slate-700 tabular-nums">
                  <span>{f.feature}</span>
                  <span className="font-semibold text-slate-900">{f.importance.toFixed(4)}</span>
                </div>
                <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-indigo-600 to-violet-600"
                    style={{
                      width: `${Math.min(100, Math.max(4, (f.importance / Math.max(0.01, featImp[0]?.importance || 1)) * 100))}%`,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </SurfaceCard>

        <SurfaceCard className="space-y-3.5">
          <div className="flex items-center gap-2 font-semibold text-base text-amber-800">
            <AlertTriangle className="h-4 w-4 text-amber-600" aria-hidden="true" />
            <span>Scientific Limitations &amp; Reproducibility</span>
          </div>
          <ul className="space-y-2 text-xs text-slate-600 leading-relaxed">
            {limitations.map((lim, idx) => (
              <li key={idx}>• {lim}</li>
            ))}
          </ul>
          <div className="surface-elevated p-3 text-[11px] font-mono text-slate-700">
            Reproduce via: data/fetch_and_clean.py → ml/train_influencer_intel.py → ml/train_auditor.py → ml/evaluate_encode_checks.py (seed=42)
          </div>
        </SurfaceCard>
      </div>
    </div>
  );
}
