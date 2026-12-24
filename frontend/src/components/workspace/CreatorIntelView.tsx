"use client";

import { useEffect, useState } from "react";
import { ArrowUpRight, Search, SlidersHorizontal } from "lucide-react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ModalDialog } from "@/components/ui/ModalDialog";
import { RiskBadge } from "@/components/ui/RiskBadge";
import { api } from "@/lib/api";
import { formatCountCompact, formatINR } from "@/lib/formatters";
import type { CreatorDetailResponse, CreatorDirectoryItem } from "@/lib/types";

interface CreatorIntelViewProps {
  selectedCreatorId: string | null;
  onSelectCreator: (id: string | null) => void;
}

export function CreatorIntelView({ selectedCreatorId, onSelectCreator }: CreatorIntelViewProps) {
  const [items, setItems] = useState<CreatorDirectoryItem[]>([]);
  const [niches, setNiches] = useState<string[]>([]);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState("");
  const [niche, setNiche] = useState("");
  const [region, setRegion] = useState("");
  const [riskFilter, setRiskFilter] = useState("");
  const [sortBy, setSortBy] = useState("pred_eng_median");
  const [loading, setLoading] = useState(false);

  const [detail, setDetail] = useState<CreatorDetailResponse | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await api.listCreators({ search, niche, region, risk_label: riskFilter, sort_by: sortBy, limit: 40 });
        if (!active) return;
        setItems(res.items);
        setTotal(res.total);
        setNiches(res.available_niches);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [search, niche, region, riskFilter, sortBy]);

  useEffect(() => {
    if (!selectedCreatorId) return;
    let active = true;
    (async () => {
      setDetailLoading(true);
      try {
        const d = await api.getCreatorDetail(selectedCreatorId);
        if (active) setDetail(d);
      } finally {
        if (active) setDetailLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [selectedCreatorId]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Creator Intelligence Directory</h1>
        <p className="text-sm text-muted mt-0.5">
          Explore {total.toLocaleString("en-IN")} anonymized creators with chronological ML predictions, 80% conformal intervals, and Isolation Forest risk signals.
        </p>
      </div>

      {/* Filters */}
      <search className="surface-card p-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="lg:col-span-2">
            <label htmlFor="creator-search" className="block text-xs font-semibold text-muted mb-1">
              Search ID, Niche, or Keywords
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted" aria-hidden="true" />
              <input
                id="creator-search"
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="e.g. skincare, CR-IN, beauty, tech..."
                className="w-full min-h-10 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] pl-9 pr-3 text-sm"
              />
            </div>
          </div>

          <div>
            <label htmlFor="creator-niche" className="block text-xs font-semibold text-muted mb-1">
              Content Niche
            </label>
            <select
              id="creator-niche"
              value={niche}
              onChange={(e) => setNiche(e.target.value)}
              className="w-full min-h-10 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 text-sm"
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
            <label htmlFor="creator-region" className="block text-xs font-semibold text-muted mb-1">
              Region &amp; Risk
            </label>
            <div className="flex gap-2">
              <select
                id="creator-region"
                aria-label="Filter by region"
                value={region}
                onChange={(e) => setRegion(e.target.value)}
                className="w-1/2 min-h-10 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 text-sm"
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
                className="w-1/2 min-h-10 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 text-sm"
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
            <label htmlFor="creator-sort" className="block text-xs font-semibold text-muted mb-1">
              Sort Order
            </label>
            <div className="flex items-center gap-1.5">
              <SlidersHorizontal className="h-4 w-4 text-muted shrink-0" aria-hidden="true" />
              <select
                id="creator-sort"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className="w-full min-h-10 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 text-sm"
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
      </search>

      {/* Creators Table */}
      <div className="surface-card overflow-hidden">
        <div className="table-region" tabIndex={0} role="region" aria-label="Creator intelligence table">
          <table className="w-full text-left text-xs">
            <thead className="bg-[var(--bg-elevated)] text-muted">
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
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-muted">
                    Loading ML creator intelligence...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-muted">
                    No creators match those filters.
                  </td>
                </tr>
              ) : (
                items.map((c) => (
                  <tr key={c.creator_id} className="hover:bg-[var(--bg-elevated)]/40">
                    <td className="px-4 py-3 font-mono font-bold">
                      {c.creator_id}
                      <span className="block text-[10px] font-sans font-normal text-muted">{c.region}</span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="font-semibold">{c.primary_niche}</span>
                      <span className="block text-[11px] text-muted">
                        {c.tier} (~{formatCountCompact(c.estimated_followers)} est.)
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono">{c.post_count}</td>
                    <td className="px-4 py-3 font-mono">{formatINR(c.estimated_cost_inr)}</td>
                    <td className="px-4 py-3 font-mono">
                      <span className="font-bold">{formatCountCompact(c.predicted_views_median)}</span>
                      <span className="block text-[10px] text-muted">
                        [{formatCountCompact(c.predicted_views_low80)} – {formatCountCompact(c.predicted_views_high80)}]
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono">
                      <span className="font-bold">{formatCountCompact(c.predicted_engagements_median)}</span>
                      <span className="block text-[10px] text-muted">{c.predicted_engagement_rate_pct}% ER</span>
                    </td>
                    <td className="px-4 py-3">
                      <RiskBadge label={c.auditor_risk_label} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => onSelectCreator(c.creator_id)}
                        className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-blue-500/35 bg-blue-500/10 px-2.5 py-1 text-xs font-semibold text-blue-600 dark:text-blue-300 hover:bg-blue-500/20 cursor-pointer"
                      >
                        <span>Inspect</span>
                        <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Native <dialog> Creator Deep-Dive */}
      <ModalDialog
        open={Boolean(selectedCreatorId)}
        onClose={() => onSelectCreator(null)}
        title={detail ? `${detail.display_label}` : `Creator Profile (${selectedCreatorId || ""})`}
      >
        {detailLoading || !detail || detail.creator_id !== selectedCreatorId ? (
          <p className="text-sm text-muted py-8 text-center">Loading historical time-series and counterfactual attributions...</p>
        ) : (
          <div className="space-y-5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-2">
                <span className="rounded-md bg-[var(--bg-elevated)] px-2.5 py-1 font-semibold">
                  {detail.tier} · {detail.region}
                </span>
                <span className="rounded-md bg-[var(--bg-elevated)] px-2.5 py-1">
                  <strong>Confidence:</strong> {detail.model_confidence_tier}
                </span>
                <span className="rounded-md bg-[var(--bg-elevated)] px-2.5 py-1">
                  <strong>Data:</strong> {detail.data_quality_tier}
                </span>
              </div>
              <RiskBadge label={detail.auditor_risk_label} />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="surface-elevated p-3">
                <span className="text-muted block">Pred. Views</span>
                <span className="font-mono font-bold text-sm">{formatCountCompact(detail.predicted_views_median)}</span>
              </div>
              <div className="surface-elevated p-3">
                <span className="text-muted block">80% Band</span>
                <span className="font-mono font-bold text-sm">
                  {formatCountCompact(detail.predicted_views_low80)}–{formatCountCompact(detail.predicted_views_high80)}
                </span>
              </div>
              <div className="surface-elevated p-3">
                <span className="text-muted block">Pred. Engagements</span>
                <span className="font-mono font-bold text-sm">{formatCountCompact(detail.predicted_engagements_median)}</span>
              </div>
              <div className="surface-elevated p-3">
                <span className="text-muted block">Sim. INR Fee</span>
                <span className="font-mono font-bold text-sm">{formatINR(detail.estimated_cost_inr)}</span>
              </div>
            </div>

            {/* Historical Post Time Series Chart */}
            {detail.post_history.length > 0 && (
              <div className="surface-elevated p-4 space-y-2">
                <p className="font-bold text-xs">Historical Post Views Trajectory ({detail.post_history.length} posts)</p>
                <div className="h-48 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={detail.post_history}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                      <XAxis dataKey="publish_dt" tick={{ fontSize: 10 }} />
                      <YAxis tickFormatter={(v) => formatCountCompact(Number(v))} tick={{ fontSize: 10 }} width={56} />
                      <Tooltip formatter={(v) => Number(v).toLocaleString("en-IN")} />
                      <Line type="monotone" dataKey="views" stroke="#3b82f6" strokeWidth={2} dot={{ r: 2.5 }} name="Views" />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}

            {/* Feature Attributions */}
            <div className="space-y-2">
              <p className="font-bold">Local Prediction Drivers</p>
              {detail.top_feature_attributions.map((a) => (
                <div key={a.feature} className="flex items-center justify-between gap-3 rounded-lg border border-[var(--border-subtle)] px-3 py-2">
                  <div>
                    <p className="font-semibold">{a.label}</p>
                    <p className="text-[11px] text-muted">{a.evidence_detail}</p>
                  </div>
                  <span className={`font-mono font-bold ${a.impact_direction === "positive" ? "text-emerald-500" : a.impact_direction === "negative" ? "text-amber-500" : "text-muted"}`}>
                    {a.impact_direction === "positive" ? "+" : a.impact_direction === "negative" ? "-" : "~"}
                    {a.magnitude_pct}%
                  </span>
                </div>
              ))}
            </div>

            {/* Auditor & Failure Risks */}
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="surface-elevated p-3 space-y-1">
                <p className="font-bold">Auditor Signals (Score {detail.auditor_consistency_score}/100)</p>
                {detail.auditor_risk_signals.map((s, i) => (
                  <p key={i} className="text-[11px] text-muted">• {s}</p>
                ))}
              </div>
              <div className="surface-elevated p-3 space-y-1">
                <p className="font-bold">What Could Make Forecast Wrong</p>
                {detail.what_could_go_wrong.map((w, i) => (
                  <p key={i} className="text-[11px] text-muted">• {w}</p>
                ))}
              </div>
            </div>
          </div>
        )}
      </ModalDialog>
    </div>
  );
}
