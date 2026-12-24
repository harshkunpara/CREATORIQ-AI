"use client";

import { useEffect, useState } from "react";
import { ArrowDownRight, ArrowUpRight, Sparkles, TrendingUp } from "lucide-react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { api } from "@/lib/api";
import type { TrendsResponse } from "@/lib/types";

export function TrendIntelView({ campaignNiches }: { campaignNiches: string[] }) {
  const [data, setData] = useState<TrendsResponse | null>(null);
  const [selectedNiche, setSelectedNiche] = useState<string>("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await api.getTrends(8);
        if (!active) return;
        setData(res);
        const match = campaignNiches.find((n) => res.niches.some((item) => item.niche === n));
        setSelectedNiche(match || res.niches[0]?.niche || "");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [campaignNiches]);

  if (loading || !data) {
    return <div className="surface-card p-8 text-center text-sm text-muted">Running Trend Scout time-series forecasting...</div>;
  }

  const activeItem = data.niches.find((n) => n.niche === selectedNiche) || data.niches[0];
  const chartData = activeItem.series.map((pt) => ({
    period: pt.period,
    historical_er: pt.kind === "historical" ? pt.engagement_rate_pct : null,
    forecast_er: pt.kind === "forecast" ? pt.engagement_rate_pct : null,
  }));
  // Bridge last historical point into forecast series so Recharts line connects smoothly
  const lastHistIdx = activeItem.series.reduce((acc, pt, i) => (pt.kind === "historical" ? i : acc), -1);
  if (lastHistIdx >= 0 && chartData[lastHistIdx]) {
    chartData[lastHistIdx].forecast_er = chartData[lastHistIdx].historical_er;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Trend Scout Intelligence</h1>
        <p className="text-sm text-muted mt-0.5">{data.source_attribution}</p>
      </div>

      {/* Top Opportunities & Declining Warnings */}
      <div className="grid gap-4 md:grid-cols-2">
        <div className="surface-card p-5 space-y-2.5">
          <div className="flex items-center gap-2 text-emerald-500 font-bold text-sm">
            <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
            <span>Emerging &amp; Rising Campaign Niches</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {data.emerging_opportunities.map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setSelectedNiche(n)}
                className="inline-flex min-h-8 items-center gap-1 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-600 dark:text-emerald-300 cursor-pointer"
              >
                <Sparkles className="h-3 w-3" aria-hidden="true" />
                <span>{n}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="surface-card p-5 space-y-2.5">
          <div className="flex items-center gap-2 text-amber-500 font-bold text-sm">
            <ArrowDownRight className="h-4 w-4" aria-hidden="true" />
            <span>Regional India Language Momentum (Q2 2026 QoQ)</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {Object.entries(data.regional_india_growth_qoq_pct).map(([lang, pct]) => (
              <span key={lang} className="rounded-lg bg-[var(--bg-elevated)] px-2.5 py-1 text-xs font-mono">
                <strong className="capitalize">{lang}</strong> +{pct}%
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Interactive Time-Series + Holt Forecast Chart */}
      {activeItem && (
        <div className="surface-card p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <TrendingUp className="h-5 w-5 text-blue-500" aria-hidden="true" />
                <h2 className="text-lg font-bold">{activeItem.niche} — Historical &amp; Holt Damped Forecast</h2>
              </div>
              <p className="text-xs text-muted mt-1">{activeItem.explanation}</p>
            </div>
            <div>
              <label htmlFor="trend-niche-select" className="visually-hidden">
                Select niche
              </label>
              <select
                id="trend-niche-select"
                value={activeItem.niche}
                onChange={(e) => setSelectedNiche(e.target.value)}
                className="min-h-10 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 text-sm font-semibold"
              >
                {data.niches.map((n) => (
                  <option key={n.niche} value={n.niche}>
                    {n.niche} ({n.direction})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                <XAxis dataKey="period" tick={{ fontSize: 11 }} />
                <YAxis unit="%" tick={{ fontSize: 11 }} width={48} />
                <Tooltip formatter={(val) => `${Number(val).toFixed(2)}%`} />
                <Legend />
                <Line
                  type="monotone"
                  dataKey="historical_er"
                  name="Historical Engagement Rate (%)"
                  stroke="#3b82f6"
                  strokeWidth={2.5}
                  dot={{ r: 3 }}
                  connectNulls={false}
                />
                <Line
                  type="monotone"
                  dataKey="forecast_er"
                  name="Holt Damped Forecast (%)"
                  stroke="#a78bfa"
                  strokeWidth={2.5}
                  strokeDasharray="6 4"
                  dot={{ r: 3 }}
                  connectNulls
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Niche Momentum Table */}
      <div className="surface-card overflow-hidden">
        <div className="table-region" tabIndex={0} role="region" aria-label="Trend momentum by niche">
          <table className="w-full text-left text-xs">
            <thead className="bg-[var(--bg-elevated)] text-muted">
              <tr>
                <th scope="col" className="px-4 py-3 font-semibold">Niche</th>
                <th scope="col" className="px-4 py-3 font-semibold">Direction</th>
                <th scope="col" className="px-4 py-3 font-semibold">Confidence Tier</th>
                <th scope="col" className="px-4 py-3 font-semibold">India QoQ Growth</th>
                <th scope="col" className="px-4 py-3 font-semibold">Hist. Eng. Shift</th>
                <th scope="col" className="px-4 py-3 font-semibold">Forecast ER</th>
                <th scope="col" className="px-4 py-3 font-semibold">Tracked Posts</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {data.niches.map((n) => (
                <tr
                  key={n.niche}
                  onClick={() => setSelectedNiche(n.niche)}
                  className={`cursor-pointer hover:bg-[var(--bg-elevated)]/50 ${selectedNiche === n.niche ? "bg-blue-500/8" : ""}`}
                >
                  <td className="px-4 py-3 font-semibold">
                    {n.niche}
                    {campaignNiches.includes(n.niche) && (
                      <span className="ml-2 rounded bg-blue-500/15 px-1.5 py-0.5 text-[10px] text-blue-500">Campaign Fit</span>
                    )}
                  </td>
                  <td className="px-4 py-3 font-semibold">{n.direction}</td>
                  <td className="px-4 py-3">{n.confidence_tier}</td>
                  <td className="px-4 py-3 font-mono text-emerald-500">+{n.india_qoq_growth_pct}%</td>
                  <td className="px-4 py-3 font-mono">{n.historical_eng_growth_pct > 0 ? "+" : ""}{n.historical_eng_growth_pct}%</td>
                  <td className="px-4 py-3 font-mono">{n.forecast_engagement_rate_pct}%</td>
                  <td className="px-4 py-3 font-mono">{n.total_posts.toLocaleString("en-IN")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
