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
import { CHART_COLORS, LIGHT_AXIS_TICK, LIGHT_TOOLTIP_STYLE } from "@/components/ui/ChartTheme";
import { Badge, ErrorAlert, SectionHeader, SkeletonCard, SkeletonTable, SurfaceCard } from "@/components/ui/SurfaceCard";
import { api } from "@/lib/api";
import type { TrendsResponse } from "@/lib/types";

export function TrendIntelView({ campaignNiches }: { campaignNiches: string[] }) {
  const [data, setData] = useState<TrendsResponse | null>(null);
  const [selectedNiche, setSelectedNiche] = useState<string>("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await api.getTrends(8);
        if (!active) return;
        setData(res);
        setErrorMsg(null);
        const match = campaignNiches.find((n) => res.niches.some((item) => item.niche === n));
        setSelectedNiche(match || res.niches[0]?.niche || "");
      } catch (err) {
        if (active) setErrorMsg(err instanceof Error ? err.message : "Failed to load Trend Scout data.");
      }
    })();
    return () => {
      active = false;
    };
  }, [campaignNiches, reloadNonce]);

  if (errorMsg) {
    return (
      <div className="space-y-6">
        <SectionHeader
          eyebrow="Time-Series Intelligence"
          title="Trend Scout Intelligence"
          description="Historical category trajectories and damped Holt linear forecasts."
        />
        <ErrorAlert title="Trend Scout Error" message={errorMsg} onRetry={() => setReloadNonce((n) => n + 1)} />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="space-y-6">
        <SectionHeader
          eyebrow="Time-Series Intelligence"
          title="Trend Scout Intelligence"
          description="Running Trend Scout time-series forecasting..."
        />
        <div className="grid gap-4 md:grid-cols-2">
          <SkeletonCard rows={2} />
          <SkeletonCard rows={2} />
        </div>
        <SkeletonTable rows={5} />
      </div>
    );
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
      <SectionHeader
        eyebrow="Time-Series Intelligence"
        title="Trend Scout Intelligence"
        description={data.source_attribution}
      />

      {/* Top Opportunities & Regional Growth */}
      <div className="grid gap-4 md:grid-cols-2">
        <SurfaceCard className="space-y-3">
          <div className="flex items-center gap-2 text-emerald-700 font-semibold text-sm">
            <ArrowUpRight className="h-4 w-4 text-emerald-600" aria-hidden="true" />
            <span>Emerging &amp; Rising Campaign Niches</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {data.emerging_opportunities.map((n) => {
              const isSelected = n === activeItem?.niche;
              return (
                <button
                  key={n}
                  type="button"
                  onClick={() => setSelectedNiche(n)}
                  className={`inline-flex min-h-8 items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium cursor-pointer transition-colors ${
                    isSelected
                      ? "border-emerald-500 bg-emerald-600 text-white"
                      : "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                  }`}
                >
                  <Sparkles className="h-3 w-3" aria-hidden="true" />
                  <span>{n}</span>
                </button>
              );
            })}
          </div>
        </SurfaceCard>

        <SurfaceCard className="space-y-3">
          <div className="flex items-center gap-2 text-indigo-700 font-semibold text-sm">
            <ArrowDownRight className="h-4 w-4 text-indigo-600" aria-hidden="true" />
            <span>Regional India Language Momentum (Q2 2026 QoQ)</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {Object.entries(data.regional_india_growth_qoq_pct).map(([lang, pct]) => (
              <span
                key={lang}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-mono text-slate-700 tabular-nums"
              >
                <strong className="font-sans font-semibold capitalize text-slate-900">{lang}</strong>{" "}
                <span className="text-emerald-700 font-semibold">+{pct}%</span>
              </span>
            ))}
          </div>
        </SurfaceCard>
      </div>

      {/* Interactive Time-Series + Holt Forecast Chart */}
      {activeItem && (
        <SurfaceCard className="space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <TrendingUp className="h-4.5 w-4.5 text-indigo-600" aria-hidden="true" />
                <h2 className="text-base font-semibold text-slate-900">
                  {activeItem.niche} — Historical &amp; Holt Damped Forecast
                </h2>
              </div>
              <p className="text-xs text-slate-600 mt-1 max-w-2xl leading-relaxed">{activeItem.explanation}</p>
            </div>
            <div>
              <label htmlFor="trend-niche-select" className="visually-hidden">
                Select niche
              </label>
              <select
                id="trend-niche-select"
                value={activeItem.niche}
                onChange={(e) => setSelectedNiche(e.target.value)}
                className="saas-input min-h-9 px-3 text-sm font-medium"
              >
                {data.niches.map((n) => (
                  <option key={n.niche} value={n.niche}>
                    {n.niche} ({n.direction})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="h-72 w-full pt-1">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData} margin={{ top: 8, right: 16, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={CHART_COLORS.grid} vertical={false} />
                <XAxis dataKey="period" tick={LIGHT_AXIS_TICK} axisLine={{ stroke: CHART_COLORS.grid }} />
                <YAxis unit="%" tick={LIGHT_AXIS_TICK} axisLine={false} tickLine={false} width={48} />
                <Tooltip
                  contentStyle={LIGHT_TOOLTIP_STYLE}
                  formatter={(val) => `${Number(val ?? 0).toFixed(2)}%`}
                />
                <Legend wrapperStyle={{ fontSize: "12px" }} />
                <Line
                  type="monotone"
                  dataKey="historical_er"
                  name="Historical Engagement Rate (%)"
                  stroke={CHART_COLORS.indigo}
                  strokeWidth={2.5}
                  dot={{ r: 3, fill: CHART_COLORS.indigo }}
                  connectNulls={false}
                />
                <Line
                  type="monotone"
                  dataKey="forecast_er"
                  name="Holt Damped Forecast (%)"
                  stroke={CHART_COLORS.violet}
                  strokeWidth={2.5}
                  strokeDasharray="6 4"
                  dot={{ r: 3, fill: CHART_COLORS.violet }}
                  connectNulls
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </SurfaceCard>
      )}

      {/* Niche Momentum Table */}
      <div className="surface-card overflow-hidden">
        <div className="table-region" tabIndex={0} role="region" aria-label="Trend momentum by niche">
          <table className="w-full text-left text-xs">
            <thead className="text-slate-600">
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
            <tbody className="divide-y divide-slate-200">
              {data.niches.map((n) => (
                <tr
                  key={n.niche}
                  onClick={() => setSelectedNiche(n.niche)}
                  className={`cursor-pointer transition-colors hover:bg-slate-50/80 ${
                    selectedNiche === n.niche ? "bg-indigo-50/60" : ""
                  }`}
                >
                  <td className="px-4 py-3 font-semibold text-slate-900">
                    <div className="flex flex-wrap items-center gap-2">
                      <span>{n.niche}</span>
                      {campaignNiches.includes(n.niche) && <Badge tone="indigo">Campaign Fit</Badge>}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <Badge tone={n.direction === "Declining" ? "amber" : n.direction === "Emerging" ? "emerald" : "slate"}>
                      {n.direction}
                    </Badge>
                  </td>
                  <td className="px-4 py-3 text-slate-700">{n.confidence_tier}</td>
                  <td className="px-4 py-3 font-mono font-semibold text-emerald-700 tabular-nums">
                    +{n.india_qoq_growth_pct}%
                  </td>
                  <td className="px-4 py-3 font-mono tabular-nums text-slate-700">
                    {n.historical_eng_growth_pct > 0 ? "+" : ""}
                    {n.historical_eng_growth_pct}%
                  </td>
                  <td className="px-4 py-3 font-mono tabular-nums font-medium text-slate-900">
                    {n.forecast_engagement_rate_pct}%
                  </td>
                  <td className="px-4 py-3 font-mono tabular-nums text-slate-600">
                    {n.total_posts.toLocaleString("en-IN")}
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
