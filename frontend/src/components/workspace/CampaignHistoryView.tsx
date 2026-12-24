"use client";

import { useState } from "react";
import { ArrowRight, CheckCircle2, History, RefreshCw } from "lucide-react";
import { formatCountCompact, formatINR } from "@/lib/formatters";
import type { CampaignHistorySummary } from "@/lib/types";

interface CampaignHistoryViewProps {
  history: CampaignHistorySummary[];
  onRefresh: () => void;
  onLoadCampaign: (id: string) => Promise<void>;
}

export function CampaignHistoryView({ history, onRefresh, onLoadCampaign }: CampaignHistoryViewProps) {
  const [compareA, setCompareA] = useState<string>("");
  const [compareB, setCompareB] = useState<string>("");
  const [loadingId, setLoadingId] = useState<string | null>(null);

  const itemA = history.find((h) => h.id === compareA) || history[0] || null;
  const itemB = history.find((h) => h.id === compareB) || history[1] || null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Campaign History &amp; Strategy Comparison</h1>
          <p className="text-sm text-muted mt-0.5">
            Reload persisted campaigns, audit revision history, or compare two saved strategies side by side.
          </p>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2 text-xs font-semibold hover:border-blue-500/60 cursor-pointer"
        >
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Refresh History</span>
        </button>
      </div>

      {history.length === 0 ? (
        <div className="surface-card p-8 text-center space-y-2">
          <History className="mx-auto h-10 w-10 text-muted" aria-hidden="true" />
          <h2 className="font-bold">No Saved Campaigns Yet</h2>
          <p className="text-sm text-muted">Run a campaign in the AI Campaign Command Center to save it to the database.</p>
        </div>
      ) : (
        <>
          <div className="surface-card overflow-hidden">
            <div className="table-region" tabIndex={0} role="region" aria-label="Saved campaign history">
              <table className="w-full text-left text-xs">
                <thead className="bg-[var(--bg-elevated)] text-muted">
                  <tr>
                    <th scope="col" className="px-4 py-3 font-semibold">Campaign ID</th>
                    <th scope="col" className="px-4 py-3 font-semibold">Title &amp; Audience</th>
                    <th scope="col" className="px-4 py-3 font-semibold">Budget / Allocated</th>
                    <th scope="col" className="px-4 py-3 font-semibold">Creators</th>
                    <th scope="col" className="px-4 py-3 font-semibold">Expected Eng.</th>
                    <th scope="col" className="px-4 py-3 font-semibold">Status</th>
                    <th scope="col" className="px-4 py-3 font-semibold text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {history.map((h) => (
                    <tr key={h.id} className="hover:bg-[var(--bg-elevated)]/40">
                      <td className="px-4 py-3 font-mono font-bold">{h.id}</td>
                      <td className="px-4 py-3">
                        <span className="font-semibold block">{h.title}</span>
                        <span className="text-[11px] text-muted">{h.target_audience}</span>
                      </td>
                      <td className="px-4 py-3 font-mono">
                        {formatINR(h.allocated_inr)} / {formatINR(h.budget_inr)}
                      </td>
                      <td className="px-4 py-3 font-mono">{h.selected_creator_count}</td>
                      <td className="px-4 py-3 font-mono">{formatCountCompact(h.expected_engagements_median)}</td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase ${
                            h.status === "approved"
                              ? "bg-emerald-500/15 text-emerald-500"
                              : "bg-blue-500/15 text-blue-500"
                          }`}
                        >
                          {h.status === "approved" && <CheckCircle2 className="h-3 w-3" aria-hidden="true" />}
                          {h.status} v{h.revision_number}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          disabled={loadingId === h.id}
                          onClick={async () => {
                            setLoadingId(h.id);
                            try {
                              await onLoadCampaign(h.id);
                            } finally {
                              setLoadingId(null);
                            }
                          }}
                          className="inline-flex min-h-8 items-center gap-1 rounded-lg bg-blue-600/15 border border-blue-500/35 px-3 py-1 text-xs font-semibold text-blue-600 dark:text-blue-300 hover:bg-blue-600/25 cursor-pointer"
                        >
                          <span>{loadingId === h.id ? "Loading..." : "Open Plan"}</span>
                          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {history.length >= 2 && itemA && itemB && (
            <div className="surface-card p-6 space-y-4">
              <h2 className="text-base font-bold">Compare Two Saved Strategies</h2>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="cmp-a" className="block text-xs font-semibold text-muted mb-1">
                    Strategy A
                  </label>
                  <select
                    id="cmp-a"
                    value={itemA.id}
                    onChange={(e) => setCompareA(e.target.value)}
                    className="w-full min-h-10 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 text-sm"
                  >
                    {history.map((h) => (
                      <option key={h.id} value={h.id}>
                        {h.id} — {h.title} ({formatINR(h.budget_inr)})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="cmp-b" className="block text-xs font-semibold text-muted mb-1">
                    Strategy B
                  </label>
                  <select
                    id="cmp-b"
                    value={itemB.id}
                    onChange={(e) => setCompareB(e.target.value)}
                    className="w-full min-h-10 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 text-sm"
                  >
                    {history.map((h) => (
                      <option key={h.id} value={h.id}>
                        {h.id} — {h.title} ({formatINR(h.budget_inr)})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2 text-xs">
                {[itemA, itemB].map((it, idx) => (
                  <div key={`${it.id}-${idx}`} className="surface-elevated p-4 space-y-1.5">
                    <p className="font-mono font-bold text-blue-500">{it.id} (v{it.revision_number})</p>
                    <p className="font-bold text-sm">{it.title}</p>
                    <p>Budget: {formatINR(it.budget_inr)} · Allocated: {formatINR(it.allocated_inr)}</p>
                    <p>Creators: {it.selected_creator_count} · Pred. Views: {formatCountCompact(it.expected_views_median)}</p>
                    <p>Pred. Engagements: {formatCountCompact(it.expected_engagements_median)}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
