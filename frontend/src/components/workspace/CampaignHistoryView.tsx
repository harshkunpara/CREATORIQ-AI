"use client";

import { useEffect, useState } from "react";
import { ArrowRight, CheckCircle2, Clock, History, RefreshCw, RotateCcw, Search, Trash2 } from "lucide-react";
import { Badge, Button, EmptyState, ErrorAlert, SectionHeader, SurfaceCard } from "@/components/ui/SurfaceCard";
import { api } from "@/lib/api";
import { formatCountCompact, formatINR } from "@/lib/formatters";
import type { CampaignDetailResponse, CampaignHistorySummary, CampaignPlan, PlanDiffSummary } from "@/lib/types";

interface CampaignHistoryViewProps {
  history: CampaignHistorySummary[];
  activeCampaignId: string | null;
  onRefresh: () => void;
  onLoadCampaign: (id: string) => Promise<void>;
  onRevisionRestored: (plan: CampaignPlan, diff: PlanDiffSummary) => void;
  onCampaignDeleted: (id: string) => Promise<void>;
}

export function CampaignHistoryView({
  history,
  activeCampaignId,
  onRefresh,
  onLoadCampaign,
  onRevisionRestored,
  onCampaignDeleted,
}: CampaignHistoryViewProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"" | "draft" | "approved">("");
  const [compareA, setCompareA] = useState<string>("");
  const [compareB, setCompareB] = useState<string>("");
  const [inspectedId, setInspectedId] = useState<string | null>(activeCampaignId);
  const [detail, setDetail] = useState<CampaignDetailResponse | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const filteredHistory = history.filter((h) => {
    const matchesStatus = !statusFilter || h.status.toLowerCase() === statusFilter;
    const q = searchQuery.trim().toLowerCase();
    const matchesQuery =
      !q ||
      h.id.toLowerCase().includes(q) ||
      h.title.toLowerCase().includes(q) ||
      h.target_audience.toLowerCase().includes(q);
    return matchesStatus && matchesQuery;
  });

  const selectedDetailId = inspectedId || activeCampaignId || filteredHistory[0]?.id || history[0]?.id || null;

  useEffect(() => {
    if (!selectedDetailId) return;
    let active = true;
    api
      .getCampaignDetail(selectedDetailId)
      .then((res) => {
        if (!active) return;
        setDetail(res);
        setDetailLoading(false);
        setErrorMsg(null);
      })
      .catch((err) => {
        if (!active) return;
        setDetailLoading(false);
        setErrorMsg(err instanceof Error ? err.message : "Failed to load campaign revision history.");
      });
    return () => {
      active = false;
    };
  }, [selectedDetailId, history]);

  const handleInspectRevisions = (id: string) => {
    setDetailLoading(true);
    setInspectedId(id);
    setStatusMsg(null);
    setErrorMsg(null);
  };

  const handleRestore = async (campaignId: string, revisionId: string, revNumber: number) => {
    setErrorMsg(null);
    setStatusMsg(null);
    setBusyKey(revisionId);
    try {
      const res = await api.restoreRevision(campaignId, revisionId);
      onRevisionRestored(res.updated_plan, res.diff);
      const updatedDetail = await api.getCampaignDetail(campaignId);
      setDetail(updatedDetail);
      setStatusMsg(
        `Restored snapshot from v${revNumber} (${revisionId}) as new Revision v${res.updated_plan.revision_number}.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to restore revision.");
    } finally {
      setBusyKey(null);
    }
  };

  const handleDelete = async (campaignId: string) => {
    setErrorMsg(null);
    setStatusMsg(null);
    setBusyKey(`del-${campaignId}`);
    try {
      await onCampaignDeleted(campaignId);
      if (selectedDetailId === campaignId) {
        setDetail(null);
        setInspectedId(null);
      }
      setStatusMsg(`Deleted campaign ${campaignId}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to delete campaign.");
    } finally {
      setBusyKey(null);
    }
  };

  const itemA = history.find((h) => h.id === compareA) || history[0] || null;
  const itemB = history.find((h) => h.id === compareB) || history[1] || null;

  return (
    <div className="space-y-6">
      <SectionHeader
        eyebrow="Governance & Versioning"
        title="Campaign Revision History & Strategy Comparison"
        description="Inspect persisted PostgreSQL/SQLite revision logs, compare before/after allocations, or restore prior campaign versions non-destructively."
        action={
          <Button variant="secondary" size="sm" onClick={onRefresh}>
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Refresh History</span>
          </Button>
        }
      />

      {errorMsg && <ErrorAlert title="History Operation Error" message={errorMsg} />}

      {statusMsg && (
        <div
          role="status"
          className="flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
          <span>{statusMsg}</span>
        </div>
      )}

      {history.length === 0 ? (
        <EmptyState
          icon={<History className="h-5 w-5" aria-hidden="true" />}
          title="No Saved Campaigns Yet"
          description="Run a campaign in the AI Campaign Command Center to persist its baseline v1 snapshot and future revisions."
        />
      ) : (
        <>
          {/* Search & Status Filters */}
          <search>
            <SurfaceCard padding="p-4">
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label htmlFor="history-search" className="block text-xs font-medium text-slate-600 mb-1.5">
                    Search Campaigns
                  </label>
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" aria-hidden="true" />
                    <input
                      id="history-search"
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Filter by campaign ID, title, or target audience..."
                      className="saas-input w-full min-h-10 pl-9 pr-3 text-sm"
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="history-status-filter" className="block text-xs font-medium text-slate-600 mb-1.5">
                    Approval Status
                  </label>
                  <select
                    id="history-status-filter"
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value as "" | "draft" | "approved")}
                    className="saas-input w-full min-h-10 px-3 text-sm"
                  >
                    <option value="">All Statuses ({history.length})</option>
                    <option value="draft">Draft</option>
                    <option value="approved">Approved</option>
                  </select>
                </div>
              </div>
            </SurfaceCard>
          </search>

          {/* Campaigns Table */}
          <div className="surface-card overflow-hidden">
            <div className="table-region" tabIndex={0} role="region" aria-label="Saved campaign history">
              <table className="w-full text-left text-xs">
                <thead className="text-slate-600">
                  <tr>
                    <th scope="col" className="px-4 py-3 font-semibold">Campaign ID</th>
                    <th scope="col" className="px-4 py-3 font-semibold">Title &amp; Audience</th>
                    <th scope="col" className="px-4 py-3 font-semibold">Budget / Allocated</th>
                    <th scope="col" className="px-4 py-3 font-semibold">Creators</th>
                    <th scope="col" className="px-4 py-3 font-semibold">Expected Eng.</th>
                    <th scope="col" className="px-4 py-3 font-semibold">Status</th>
                    <th scope="col" className="px-4 py-3 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredHistory.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                        No campaigns match your search or status filter.
                      </td>
                    </tr>
                  ) : (
                    filteredHistory.map((h) => (
                      <tr
                        key={h.id}
                        className={`hover:bg-slate-50/80 transition-colors ${
                          selectedDetailId === h.id ? "bg-indigo-50/60" : ""
                        }`}
                      >
                        <td className="px-4 py-3 font-mono font-semibold text-slate-900">{h.id}</td>
                        <td className="px-4 py-3">
                          <span className="font-semibold text-slate-900 block">{h.title}</span>
                          <span className="text-[11px] text-slate-500">{h.target_audience}</span>
                        </td>
                        <td className="px-4 py-3 font-mono tabular-nums text-slate-900">
                          {formatINR(h.allocated_inr)} / {formatINR(h.budget_inr)}
                        </td>
                        <td className="px-4 py-3 font-mono tabular-nums text-slate-700">{h.selected_creator_count}</td>
                        <td className="px-4 py-3 font-mono tabular-nums text-slate-900">
                          {formatCountCompact(h.expected_engagements_median)}
                        </td>
                        <td className="px-4 py-3">
                          <Badge tone={h.status === "approved" ? "emerald" : "indigo"}>
                            {h.status === "approved" && <CheckCircle2 className="h-3 w-3" aria-hidden="true" />}
                            <span>
                              {h.status.toUpperCase()} v{h.revision_number}
                            </span>
                          </Badge>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleInspectRevisions(h.id)}
                              className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 hover:border-slate-300 cursor-pointer"
                            >
                              <Clock className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                              <span>Revisions</span>
                            </button>
                            <button
                              type="button"
                              disabled={busyKey === `load-${h.id}`}
                              onClick={async () => {
                                setBusyKey(`load-${h.id}`);
                                try {
                                  await onLoadCampaign(h.id);
                                } finally {
                                  setBusyKey(null);
                                }
                              }}
                              className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 cursor-pointer"
                            >
                              <span>{busyKey === `load-${h.id}` ? "Loading..." : "Open Plan"}</span>
                              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              disabled={busyKey === `del-${h.id}`}
                              aria-label={`Delete campaign ${h.id}`}
                              onClick={() => handleDelete(h.id)}
                              className="inline-flex min-h-8 items-center justify-center rounded-lg border border-rose-200 bg-rose-50/70 px-2 py-1 text-rose-700 hover:bg-rose-100 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Selected Campaign Revision Timeline */}
          {selectedDetailId && (
            <SurfaceCard className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    Revision Timeline for <span className="font-mono text-indigo-600">{selectedDetailId}</span>
                  </h2>
                  <p className="text-xs text-slate-500">
                    {detail
                      ? `${detail.title} · Current v${detail.revision_number} (${detail.revisions.length} saved revision snapshot(s))`
                      : "Loading snapshots..."}
                  </p>
                </div>
              </div>

              {detailLoading || !detail || detail.id !== selectedDetailId ? (
                <p className="text-xs text-slate-500 py-4">Loading persisted campaign revisions...</p>
              ) : detail.revisions.length === 0 ? (
                <p className="text-xs text-slate-500 py-2">
                  No revision snapshots logged yet for this legacy record. Recalculate or revise the plan to begin tracking revisions.
                </p>
              ) : (
                <div className="space-y-3">
                  {detail.revisions.map((rev) => {
                    const cs = rev.change_summary;
                    const isOriginal = rev.revision_number === 1;
                    const isLatest = rev.revision_number === detail.revision_number;
                    return (
                      <div key={rev.revision_id} className="surface-elevated p-4 space-y-2.5 text-xs">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono font-semibold text-violet-700">
                                {rev.revision_id} · v{rev.revision_number}
                              </span>
                              {isOriginal && <Badge tone="emerald">Original Plan</Badge>}
                              {isLatest && <Badge tone="indigo">Active Version</Badge>}
                              <span className="font-mono text-[11px] text-slate-500">
                                {new Date(rev.created_at).toLocaleString()}
                              </span>
                            </div>
                            <p className="font-semibold text-slate-800">
                              Instruction:{" "}
                              <span className="font-normal text-slate-600">
                                {rev.manager_instruction || "Parameter update"}
                              </span>
                            </p>
                          </div>

                          {!isLatest && (
                            <button
                              type="button"
                              disabled={busyKey === rev.revision_id}
                              onClick={() => handleRestore(detail.id, rev.revision_id, rev.revision_number)}
                              className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-indigo-200 bg-white px-3 py-1 text-xs font-semibold text-indigo-700 hover:bg-indigo-50 cursor-pointer disabled:opacity-50"
                            >
                              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>{busyKey === rev.revision_id ? "Restoring..." : `Restore v${rev.revision_number}`}</span>
                            </button>
                          )}
                        </div>

                        <div className="grid gap-2 sm:grid-cols-4">
                          <div className="rounded-lg border border-slate-200 bg-white px-3 py-2">
                            <span className="text-slate-500 block">Budget Transition</span>
                            <span className="font-mono font-semibold text-slate-900 tabular-nums">
                              {formatINR(rev.previous_budget_inr)} → {formatINR(rev.new_budget_inr)}
                            </span>
                          </div>
                          <div className="rounded-lg border border-slate-200 bg-white px-3 py-2">
                            <span className="text-slate-500 block">Views Before → After</span>
                            <span className="font-mono font-semibold text-slate-900 tabular-nums">
                              {formatCountCompact(cs.previous_views_median ?? 0)} → {formatCountCompact(cs.new_views_median ?? 0)}
                            </span>
                          </div>
                          <div className="rounded-lg border border-slate-200 bg-white px-3 py-2">
                            <span className="text-slate-500 block">Eng. Before → After</span>
                            <span className="font-mono font-semibold text-slate-900 tabular-nums">
                              {formatCountCompact(cs.previous_engagements_median ?? 0)} →{" "}
                              {formatCountCompact(cs.new_engagements_median ?? 0)}
                            </span>
                          </div>
                          <div className="rounded-lg border border-slate-200 bg-white px-3 py-2">
                            <span className="text-slate-500 block">Roster Diff</span>
                            <span className="font-mono font-semibold text-slate-900 tabular-nums">
                              +{cs.added_creators?.length ?? 0} added / -{cs.removed_creators?.length ?? 0} removed
                            </span>
                          </div>
                        </div>

                        {cs.tradeoff_notes?.length > 0 && (
                          <ul className="text-[11px] text-slate-600 space-y-0.5">
                            {cs.tradeoff_notes.map((n, i) => (
                              <li key={i}>• {n}</li>
                            ))}
                          </ul>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </SurfaceCard>
          )}

          {history.length >= 2 && itemA && itemB && (
            <SurfaceCard className="space-y-4">
              <h2 className="text-base font-semibold text-slate-900">Compare Two Saved Strategies</h2>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="cmp-a" className="block text-xs font-medium text-slate-600 mb-1.5">
                    Strategy A
                  </label>
                  <select
                    id="cmp-a"
                    value={itemA.id}
                    onChange={(e) => setCompareA(e.target.value)}
                    className="saas-input w-full min-h-10 px-3 text-sm"
                  >
                    {history.map((h) => (
                      <option key={h.id} value={h.id}>
                        {h.id} — {h.title} ({formatINR(h.budget_inr)})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="cmp-b" className="block text-xs font-medium text-slate-600 mb-1.5">
                    Strategy B
                  </label>
                  <select
                    id="cmp-b"
                    value={itemB.id}
                    onChange={(e) => setCompareB(e.target.value)}
                    className="saas-input w-full min-h-10 px-3 text-sm"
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
                    <p className="font-mono font-semibold text-indigo-600">
                      {it.id} (v{it.revision_number})
                    </p>
                    <p className="font-semibold text-sm text-slate-900">{it.title}</p>
                    <p className="text-slate-700 tabular-nums">
                      Budget: {formatINR(it.budget_inr)} · Allocated: {formatINR(it.allocated_inr)}
                    </p>
                    <p className="text-slate-700 tabular-nums">
                      Creators: {it.selected_creator_count} · Pred. Views: {formatCountCompact(it.expected_views_median)}
                    </p>
                    <p className="text-slate-700 tabular-nums">
                      Pred. Engagements: {formatCountCompact(it.expected_engagements_median)}
                    </p>
                  </div>
                ))}
              </div>
            </SurfaceCard>
          )}
        </>
      )}
    </div>
  );
}
