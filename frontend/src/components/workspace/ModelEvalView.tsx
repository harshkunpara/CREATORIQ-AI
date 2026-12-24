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
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    api
      .getModelEvaluation()
      .then((res) => {
        if (active) setPayload(res as { evaluation: EvaluationReportPayload; dataset_manifest: Record<string, unknown> });
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading || !payload) {
    return <div className="surface-card p-8 text-center text-sm text-muted">Loading EnCode 2027 model validation artifacts...</div>;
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
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Model Evaluation &amp; Research Validation</h1>
        <p className="text-sm text-muted mt-0.5">
          All four official EnCode 2027 checks computed chronologically on real public post data (zero fabricated metrics).
        </p>
      </div>

      {/* Dataset & Split Summary */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="surface-card p-5 space-y-1">
          <div className="flex items-center justify-between text-xs text-muted font-semibold">
            <span>Deduplicated Posts</span>
            <Database className="h-4 w-4 text-blue-500" aria-hidden="true" />
          </div>
          <p className="text-2xl font-extrabold font-mono">{Number(ds.total_dedup_posts || 0).toLocaleString("en-IN")}</p>
          <p className="text-xs text-muted">{Number(ds.total_creators || 0).toLocaleString("en-IN")} anonymized creators</p>
        </div>
        <div className="surface-card p-5 space-y-1">
          <div className="flex items-center justify-between text-xs text-muted font-semibold">
            <span>Train / Cal / Test Split</span>
            <Layers className="h-4 w-4 text-violet-500" aria-hidden="true" />
          </div>
          <p className="text-lg font-extrabold font-mono">
            {splits.train_count} / {splits.calibration_count} / {splits.test_count}
          </p>
          <p className="text-[11px] text-muted">Test: {splits.test_period}</p>
        </div>
        <div className="surface-card p-5 space-y-1">
          <div className="flex items-center justify-between text-xs text-muted font-semibold">
            <span>Selected Primary Model</span>
            <BarChart3 className="h-4 w-4 text-emerald-500" aria-hidden="true" />
          </div>
          <p className="text-lg font-extrabold">{c1.primary_model}</p>
          <p className="text-xs text-muted">
            Log RMSE {c2.primary_ml?.log_rmse} ({(c2.ml_vs_recent_avg_log_rmse_improvement_pct ?? 0) >= 0 ? "+" : ""}
            {c2.ml_vs_recent_avg_log_rmse_improvement_pct ?? 0}% vs Recent-Avg)
          </p>
        </div>
        <div className="surface-card p-5 space-y-1">
          <div className="flex items-center justify-between text-xs text-muted font-semibold">
            <span>CQR Empirical Coverage</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-500" aria-hidden="true" />
          </div>
          <p className="text-lg font-extrabold font-mono">
            {c3.overall?.empirical_coverage_80_pct}% / {c3.overall?.empirical_coverage_90_pct}%
          </p>
          <p className="text-xs text-muted">Target 80% &amp; 90% future test intervals</p>
        </div>
      </div>

      {/* Check 1 & 2: Chronological Models & Baselines */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="surface-card p-6 lg:col-span-7 space-y-4">
          <h2 className="text-base font-bold">Check 1: Chronological Model Comparison (Future Test Fold)</h2>
          <div className="table-region" tabIndex={0} role="region" aria-label="Chronological model comparison">
            <table className="w-full text-left text-xs">
              <thead className="bg-[var(--bg-elevated)] text-muted">
                <tr>
                  <th scope="col" className="px-3.5 py-2.5 font-semibold">Model Family</th>
                  <th scope="col" className="px-3.5 py-2.5 font-semibold">Log RMSE</th>
                  <th scope="col" className="px-3.5 py-2.5 font-semibold">Log MAE</th>
                  <th scope="col" className="px-3.5 py-2.5 font-semibold">R² (Log)</th>
                  <th scope="col" className="px-3.5 py-2.5 font-semibold">Median APE</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {modelRows.map((m) => (
                  <tr key={m.name} className={m.name === c1.primary_model ? "bg-blue-500/8 font-semibold" : ""}>
                    <td className="px-3.5 py-2.5">
                      {m.name}
                      {m.name === c1.primary_model && (
                        <span className="ml-2 rounded bg-blue-500/15 px-1.5 py-0.5 text-[10px] text-blue-500">Primary</span>
                      )}
                    </td>
                    <td className="px-3.5 py-2.5 font-mono">{m.log_rmse}</td>
                    <td className="px-3.5 py-2.5 font-mono">{m.log_mae}</td>
                    <td className="px-3.5 py-2.5 font-mono">{m.r2_log}</td>
                    <td className="px-3.5 py-2.5 font-mono">{m.median_ape_pct}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-[11px] text-muted">
            Train Period: {splits.train_period} · Calibration Period: {splits.calibration_period} · Held-Out Future Test: {splits.test_period}
          </p>
        </div>

        <div className="surface-card p-6 lg:col-span-5 space-y-3">
          <h2 className="text-base font-bold">Check 2: vs. Recent-Avg &amp; LLM Baselines</h2>
          <p className="text-xs text-muted">{c2.llm_baseline?.note}</p>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={baselineChart}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                <XAxis dataKey="model" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 11 }} width={40} />
                <Tooltip />
                <Legend />
                <Bar dataKey="log_rmse" name="Log RMSE (Lower Better)" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                <Bar dataKey="log_mae" name="Log MAE (Lower Better)" fill="#8b5cf6" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Check 3 & 4: Calibration + Selection Benchmark */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="surface-card p-6 space-y-4">
          <h2 className="text-base font-bold">Check 3: Prediction Interval Calibration by Creator History</h2>
          <div className="table-region" tabIndex={0} role="region" aria-label="Interval calibration by creator history">
            <table className="w-full text-left text-xs">
              <thead className="bg-[var(--bg-elevated)] text-muted">
                <tr>
                  <th scope="col" className="px-4 py-2.5 font-semibold">History Depth</th>
                  <th scope="col" className="px-4 py-2.5 font-semibold">Test Samples</th>
                  <th scope="col" className="px-4 py-2.5 font-semibold">80% Coverage</th>
                  <th scope="col" className="px-4 py-2.5 font-semibold">90% Coverage</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {calibBuckets.map((b) => (
                  <tr key={b.bucket}>
                    <td className="px-4 py-2.5 font-semibold">{b.bucket}</td>
                    <td className="px-4 py-2.5 font-mono">{b.sample_count}</td>
                    <td className="px-4 py-2.5 font-mono text-emerald-500">{b.empirical_80_pct}%</td>
                    <td className="px-4 py-2.5 font-mono text-blue-500">{b.empirical_90_pct}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="surface-card p-6 space-y-4">
          <h2 className="text-base font-bold">Check 4: Selection vs. Most-Followed (Identical Budget)</h2>
          <div className="grid gap-3 sm:grid-cols-2 text-xs">
            {[
              { label: "₹10,00,000 Budget", data: c4.budget_10_lakh },
              { label: "₹6,00,000 Budget", data: c4.budget_6_lakh },
            ].map((sc) => (
              <div key={sc.label} className="surface-elevated p-4 space-y-2">
                <p className="font-bold text-sm">{sc.label}</p>
                <p>
                  <span className="text-muted">CreatorIQ MILP:</span>{" "}
                  <strong className="font-mono text-emerald-500">
                    {formatCountCompact(sc.data?.creatoriq_optimized?.expected_authentic_engagements || 0)} eng.
                  </strong>{" "}
                  ({sc.data?.creatoriq_optimized?.creators || 0} creators, {formatINR(sc.data?.creatoriq_optimized?.total_spend_inr || 0)})
                </p>
                <p>
                  <span className="text-muted">Most-Followed:</span>{" "}
                  <strong className="font-mono">
                    {formatCountCompact(sc.data?.most_followed_baseline?.expected_authentic_engagements || 0)} eng.
                  </strong>{" "}
                  ({sc.data?.most_followed_baseline?.creators || 0} creators, {formatINR(sc.data?.most_followed_baseline?.total_spend_inr || 0)})
                </p>
                <p className="font-bold text-blue-500 pt-1 border-t border-[var(--border-subtle)]">
                  Authentic Engagement Lift: +{sc.data?.authentic_engagement_lift_pct || 0}%
                </p>
              </div>
            ))}
          </div>
          <p className="text-[11px] text-muted">{c4.pricing_disclaimer}</p>
        </div>
      </div>

      {/* Feature Importance + Limitations */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="surface-card p-6 space-y-3">
          <h2 className="text-base font-bold">Top Permutation Feature Importances (Calibration Fold)</h2>
          <div className="space-y-2">
            {featImp.slice(0, 8).map((f) => (
              <div key={f.feature} className="space-y-1 text-xs">
                <div className="flex justify-between font-mono">
                  <span>{f.feature}</span>
                  <span>{f.importance.toFixed(4)}</span>
                </div>
                <div className="h-2 rounded-full bg-[var(--bg-elevated)] overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-blue-500 to-violet-500"
                    style={{ width: `${Math.min(100, Math.max(4, (f.importance / Math.max(0.01, featImp[0]?.importance || 1)) * 100))}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="surface-card p-6 space-y-3">
          <div className="flex items-center gap-2 font-bold text-base text-amber-500">
            <AlertTriangle className="h-4 w-4" aria-hidden="true" />
            <span>Scientific Limitations &amp; Reproducibility</span>
          </div>
          <ul className="space-y-2 text-xs text-muted leading-relaxed">
            {limitations.map((lim, idx) => (
              <li key={idx}>• {lim}</li>
            ))}
          </ul>
          <div className="surface-elevated p-3 text-[11px] font-mono">
            Reproduce via: data/fetch_and_clean.py → ml/train_influencer_intel.py → ml/train_auditor.py → ml/evaluate_encode_checks.py (seed=42)
          </div>
        </div>
      </div>
    </div>
  );
}
