"use client";

import { useEffect, useState } from "react";
import { ArrowUpRight, Search, SlidersHorizontal, Users } from "lucide-react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { CHART_COLORS, LIGHT_AXIS_TICK, LIGHT_TOOLTIP_STYLE } from "@/components/ui/ChartTheme";
import { ModalDialog } from "@/components/ui/ModalDialog";
import { RiskBadge } from "@/components/ui/RiskBadge";
import { Badge, EmptyState, ErrorAlert, SectionHeader, SkeletonTable, SurfaceCard } from "@/components/ui/SurfaceCard";
import { api } from "@/lib/api";
import { formatCountCompact, formatINR } from "@/lib/formatters";
import type { CreatorDetailResponse, CreatorDirectoryItem } from "@/lib/types";

interface CreatorIntelViewProps {
  selectedCreatorId: string | null;
  onSelectCreator: (id: string | null) => void;
}

export function CreatorIntelView({ selectedCreatorId, onSelectCreator }: CreatorIntelViewProps) {
  const [items, setItems] = useState<CreatorDirectoryItem[] | null>(null);
  const [niches, setNiches] = useState<string[]>([]);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState("");
  const [niche, setNiche] = useState("");
  const [region, setRegion] = useState("");
  const [riskFilter, setRiskFilter] = useState("");
  const [sortBy, setSortBy] = useState("pred_eng_median");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  const [detail, setDetail] = useState<CreatorDetailResponse | null>(null);
  const [detailError, setDetailError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await api.listCreators({ search, niche, region, risk_label: riskFilter, sort_by: sortBy, limit: 40 });
        if (!active) return;
        setItems(res.items);
        setTotal(res.total);
        setNiches(res.available_niches);
        setErrorMsg(null);
      } catch (err) {
        if (!active) return;
        setErrorMsg(err instanceof Error ? err.message : "Failed to load creator directory.");
        setItems([]);
      }
    })();
    return () => {
      active = false;
    };
  }, [search, niche, region, riskFilter, sortBy, reloadNonce]);

  useEffect(() => {
    if (!selectedCreatorId) return;
    let active = true;
    (async () => {
      try {
        const d = await api.getCreatorDetail(selectedCreatorId);
        if (!active) return;
        setDetail(d);
        setDetailError(null);
      } catch (err) {
        if (active) setDetailError(err instanceof Error ? err.message : "Failed to load creator details.");
      }
    })();
    return () => {
      active = false;
    };
  }, [selectedCreatorId]);

  return (
    <div className="space-y-6">
      <SectionHeader
        eyebrow="ML Performance Intelligence"
        title="Creator Intelligence Directory"
        description={`Explore ${total.toLocaleString("en-IN")} anonymized creators with chronological ML predictions, 80% conformal intervals, and Isolation Forest risk signals.`}
        badge={<Badge tone="indigo">{total.toLocaleString("en-IN")} Creators Indexed</Badge>}
      />

      {errorMsg && (
        <ErrorAlert
          title="Creator Directory Error"
          message={errorMsg}
          onRetry={() => setReloadNonce((n) => n + 1)}
        />
      )}

      {/* Search & Filters */}
      <search>
        <SurfaceCard padding="p-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div className="lg:col-span-2">
              <label htmlFor="creator-search" className="block text-xs font-medium text-slate-600 mb-1.5">
                Search ID, Niche, or Keywords
              </label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" aria-hidden="true" />
                <input
                  id="creator-search"
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="e.g. skincare, CR-IN, beauty, tech..."
                  className="saas-input w-full min-h-10 pl-9 pr-3 text-sm"
                />
              </div>
            </div>

            <div>
              <label htmlFor="creator-niche" className="block text-xs font-medium text-slate-600 mb-1.5">
                Content Niche
              </label>
              <select
                id="creator-niche"
                value={niche}
                onChange={(e) => setNiche(e.target.value)}
                className="saas-input w-full min-h-10 px-3 text-sm"
              >
                <option value="">All Niches</option>
                {niches.map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="creator-region" className="block text-xs font-medium text-slate-600 mb-1.5">
                Region &amp; Risk
              </label>
              <div className="flex gap-2">
                <select
                  id="creator-region"
                  aria-label="Filter by region"
                  value={region}
                  onChange={(e) => setRegion(e.target.value)}
                  className="saas-input w-1/2 min-h-10 px-2 text-sm"
                >
                  <option value="">All</option>
                  <option value="IN">IN</option>
                  <option value="US">US</option>
                  <option value="GB">GB</option>
                </select>
                <select
                  aria-label="Filter by risk signal"
                  value={riskFilter}
                  onChange={(e) => setRiskFilter(e.target.value)}
                  className="saas-input w-1/2 min-h-10 px-2 text-sm"
                >
                  <option value="">Any Risk</option>
                  <option value="LOW_RISK">Low Risk</option>
                  <option value="ELEVATED_RISK_SIGNAL">Elevated</option>
                  <option value="HIGH_RISK_SIGNAL">High Risk</option>
                  <option value="INSUFFICIENT_EVIDENCE">Low Data</option>
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="creator-sort" className="block text-xs font-medium text-slate-600 mb-1.5">
                Sort Order
              </label>
              <div className="flex items-center gap-1.5">
                <SlidersHorizontal className="h-4 w-4 text-slate-400 shrink-0" aria-hidden="true" />
                <select
                  id="creator-sort"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value)}
                  className="saas-input w-full min-h-10 px-2.5 text-sm"
                >
                  <option value="pred_eng_median">Predicted Engagements</option>
                  <option value="pred_views_median">Predicted Views</option>
                  <option value="post_count">Tracked Posts</option>
                  <option value="estimated_cost_inr">Simulated INR Fee</option>
                  <option value="consistency_score">Consistency Score</option>
                </select>
              </div>
            </div>
          </div>
        </SurfaceCard>
      </search>

      {/* Creators Table */}
      {items === null ? (
        <SkeletonTable rows={7} />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Users className="h-5 w-5" aria-hidden="true" />}
          title="No creators match those filters"
          description="Try broadening the niche, region, risk signal, or search term."
        />
      ) : (
        <div className="surface-card overflow-hidden">
          <div className="table-region" tabIndex={0} role="region" aria-label="Creator intelligence table">
            <table className="w-full text-left text-xs">
              <thead className="text-slate-600">
                <tr>
                  <th scope="col" className="px-4 py-3 font-semibold">Creator ID</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Niche &amp; Tier</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Posts</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Sim. Fee (INR)</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Pred. Views (80% CQR)</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Pred. Engagements</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Auditor Signal</th>
                  <th scope="col" className="px-4 py-3 font-semibold text-right">Inspect</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {items.map((c) => (
                  <tr key={c.creator_id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="px-4 py-3 font-mono font-semibold text-slate-900">
                      {c.creator_id}
                      <span className="block text-[10px] font-sans font-normal text-slate-500">{c.region}</span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="font-semibold text-slate-900">{c.primary_niche}</span>
                      <span className="block text-[11px] text-slate-500 tabular-nums">
                        {c.tier} (~{formatCountCompact(c.estimated_followers)} est.)
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono tabular-nums text-slate-700">{c.post_count}</td>
                    <td className="px-4 py-3 font-mono tabular-nums font-medium text-slate-900">
                      {formatINR(c.estimated_cost_inr)}
                    </td>
                    <td className="px-4 py-3 font-mono tabular-nums">
                      <span className="font-semibold text-slate-900">{formatCountCompact(c.predicted_views_median)}</span>
                      <span className="block text-[10px] text-slate-500">
                        [{formatCountCompact(c.predicted_views_low80)} – {formatCountCompact(c.predicted_views_high80)}]
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono tabular-nums">
                      <span className="font-semibold text-slate-900">
                        {formatCountCompact(c.predicted_engagements_median)}
                      </span>
                      <span className="block text-[10px] text-slate-500">{c.predicted_engagement_rate_pct}% ER</span>
                    </td>
                    <td className="px-4 py-3">
                      <RiskBadge label={c.auditor_risk_label} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => onSelectCreator(c.creator_id)}
                        className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-medium text-indigo-700 hover:bg-indigo-100 cursor-pointer transition-colors"
                      >
                        <span>Inspect</span>
                        <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Native <dialog> Creator Deep-Dive */}
      <ModalDialog
        open={Boolean(selectedCreatorId)}
        onClose={() => onSelectCreator(null)}
        title={detail && detail.creator_id === selectedCreatorId ? detail.display_label : `Creator Profile (${selectedCreatorId || ""})`}
        subtitle={
          detail && detail.creator_id === selectedCreatorId
            ? `${detail.primary_niche} · ${detail.tier} · Region: ${detail.region}`
            : undefined
        }
      >
        {detailError ? (
          <ErrorAlert title="Failed to load creator details" message={detailError} />
        ) : !detail || detail.creator_id !== selectedCreatorId ? (
          <p className="text-sm text-slate-500 py-8 text-center">
            Loading historical time-series and counterfactual attributions...
          </p>
        ) : (
          <div className="space-y-5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-2 text-slate-700">
                <span className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 font-medium">
                  {detail.tier} · {detail.region}
                </span>
                <span className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1">
                  <strong className="font-semibold text-slate-900">Confidence:</strong> {detail.model_confidence_tier}
                </span>
                <span className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1">
                  <strong className="font-semibold text-slate-900">Data:</strong> {detail.data_quality_tier}
                </span>
              </div>
              <RiskBadge label={detail.auditor_risk_label} />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="surface-elevated p-3">
                <span className="text-slate-500 block">Pred. Views</span>
                <span className="font-mono font-semibold text-sm text-slate-900 tabular-nums">
                  {formatCountCompact(detail.predicted_views_median)}
                </span>
              </div>
              <div className="surface-elevated p-3">
                <span className="text-slate-500 block">80% Band</span>
                <span className="font-mono font-semibold text-sm text-slate-900 tabular-nums">
                  {formatCountCompact(detail.predicted_views_low80)}–{formatCountCompact(detail.predicted_views_high80)}
                </span>
              </div>
              <div className="surface-elevated p-3">
                <span className="text-slate-500 block">Pred. Engagements</span>
                <span className="font-mono font-semibold text-sm text-slate-900 tabular-nums">
                  {formatCountCompact(detail.predicted_engagements_median)}
                </span>
              </div>
              <div className="surface-elevated p-3">
                <span className="text-slate-500 block">Sim. INR Fee</span>
                <span className="font-mono font-semibold text-sm text-indigo-700 tabular-nums">
                  {formatINR(detail.estimated_cost_inr)}
                </span>
              </div>
            </div>

            {/* Historical Post Time Series Chart */}
            {detail.post_history.length > 0 && (
              <div className="surface-elevated p-4 space-y-2">
                <p className="font-semibold text-xs text-slate-900">
                  Historical Post Views Trajectory ({detail.post_history.length} posts)
                </p>
                <div className="h-48 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={detail.post_history}>
                      <CartesianGrid strokeDasharray="3 3" stroke={CHART_COLORS.grid} vertical={false} />
                      <XAxis dataKey="publish_dt" tick={LIGHT_AXIS_TICK} axisLine={{ stroke: CHART_COLORS.grid }} />
                      <YAxis
                        tickFormatter={(v) => formatCountCompact(Number(v))}
                        tick={LIGHT_AXIS_TICK}
                        axisLine={false}
                        tickLine={false}
                        width={56}
                      />
                      <Tooltip
                        contentStyle={LIGHT_TOOLTIP_STYLE}
                        formatter={(v) => [Number(v ?? 0).toLocaleString("en-IN"), "Views"]}
                      />
                      <Line
                        type="monotone"
                        dataKey="views"
                        stroke={CHART_COLORS.indigo}
                        strokeWidth={2}
                        dot={{ r: 2.5, fill: CHART_COLORS.indigo }}
                        name="Views"
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}

            {/* Feature Attributions */}
            <div className="space-y-2">
              <p className="font-semibold text-slate-900">Local Prediction Drivers</p>
              {detail.top_feature_attributions.map((a) => (
                <div
                  key={a.feature}
                  className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-3 py-2"
                >
                  <div>
                    <p className="font-medium text-slate-900">{a.label}</p>
                    <p className="text-[11px] text-slate-500">{a.evidence_detail}</p>
                  </div>
                  <span
                    className={`font-mono font-semibold tabular-nums ${
                      a.impact_direction === "positive"
                        ? "text-emerald-700"
                        : a.impact_direction === "negative"
                          ? "text-amber-700"
                          : "text-slate-500"
                    }`}
                  >
                    {a.impact_direction === "positive" ? "+" : a.impact_direction === "negative" ? "-" : "~"}
                    {a.magnitude_pct}%
                  </span>
                </div>
              ))}
            </div>

            {/* Auditor & Failure Risks */}
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="surface-elevated p-3.5 space-y-1">
                <p className="font-semibold text-slate-900">
                  Auditor Signals (Score {detail.auditor_consistency_score}/100)
                </p>
                {detail.auditor_risk_signals.map((s, i) => (
                  <p key={i} className="text-[11px] text-slate-600">
                    • {s}
                  </p>
                ))}
              </div>
              <div className="rounded-xl border border-amber-200 bg-amber-50/40 p-3.5 space-y-1">
                <p className="font-semibold text-amber-800">What Could Make Forecast Wrong</p>
                {detail.what_could_go_wrong.map((w, i) => (
                  <p key={i} className="text-[11px] text-slate-700">
                    • {w}
                  </p>
                ))}
              </div>
            </div>
          </div>
        )}
      </ModalDialog>
    </div>
  );
}
