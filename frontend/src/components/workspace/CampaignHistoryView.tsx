"use client";

import { useEffect, useState } from "react";
import { AlertCircle, ArrowRight, CheckCircle2, Clock, History, RefreshCw, RotateCcw, Trash2 } from "lucide-react";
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
  const [compareA, setCompareA] = useState<string>("");
  const [compareB, setCompareB] = useState<string>("");
  const [inspectedId, setInspectedId] = useState<string | null>(activeCampaignId);
  const [detail, setDetail] = useState<CampaignDetailResponse | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const selectedDetailId = inspectedId || activeCampaignId || history[0]?.id || null;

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
      setStatusMsg(`Restored snapshot from v${revNumber} (${revisionId}) as new Revision v${res.updated_plan.revision_number}.`);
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
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Campaign Revision History &amp; Strategy Comparison</h1>
          <p className="text-sm text-muted mt-0.5">
            Inspect full PostgreSQL/SQLite revision logs, compare before/after allocations, or restore prior campaign versions non-destructively.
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

      {errorMsg && (
        <div role="alert" className="flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs font-semibold text-rose-500">
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{errorMsg}</span>
        </div>
      )}

      {statusMsg && (
        <div role="status" className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-xs font-semibold text-emerald-500">
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{statusMsg}</span>
        </div>
      )}

      {history.length === 0 ? (
        <div className="surface-card p-8 text-center space-y-2">
          <History className="mx-auto h-10 w-10 text-muted" aria-hidden="true" />
          <h2 className="font-bold">No Saved Campaigns Yet</h2>
          <p className="text-sm text-muted">Run a campaign in the AI Campaign Command Center to persist its baseline v1 snapshot and future revisions.</p>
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
                    <th scope="col" className="px-4 py-3 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {history.map((h) => (
                    <tr
                      key={h.id}
                      className={`hover:bg-[var(--bg-elevated)]/40 ${selectedDetailId === h.id ? "bg-blue-500/5" : ""}`}
                    >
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
                        <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleInspectRevisions(h.id)}
                            className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-[var(--border-subtle)] px-2.5 py-1 text-xs font-semibold hover:border-violet-500/60 cursor-pointer"
                          >
                            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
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
                            className="inline-flex min-h-8 items-center gap-1 rounded-lg bg-blue-600/15 border border-blue-500/35 px-2.5 py-1 text-xs font-semibold text-blue-600 dark:text-blue-300 hover:bg-blue-600/25 cursor-pointer"
                          >
                            <span>{busyKey === `load-${h.id}` ? "Loading..." : "Open Plan"}</span>
                            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            disabled={busyKey === `del-${h.id}`}
                            aria-label={`Delete campaign ${h.id}`}
                            onClick={() => handleDelete(h.id)}
                            className="inline-flex min-h-8 items-center justify-center rounded-lg border border-rose-500/35 px-2 py-1 text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Selected Campaign Revision Timeline */}
          {selectedDetailId && (
            <div className="surface-card p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold">
                    Revision Timeline for <span className="font-mono text-blue-500">{selectedDetailId}</span>
                  </h2>
                  <p className="text-xs text-muted">
                    {detail ? `${detail.title} · Current v${detail.revision_number} (${detail.revisions.length} saved revision snapshot(s))` : "Loading snapshots..."}
                  </p>
                </div>
              </div>

              {detailLoading || !detail || detail.id !== selectedDetailId ? (
                <p className="text-xs text-muted py-4">Loading persisted campaign revisions...</p>
              ) : detail.revisions.length === 0 ? (
                <p className="text-xs text-muted py-2">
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
                          <div className="space-y-0.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono font-bold text-violet-600 dark:text-violet-300">
                                {rev.revision_id} · v{rev.revision_number}
                              </span>
                              {isOriginal && (
                                <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-500">
                                  Original Plan
                                </span>
                              )}
                              {isLatest && (
                                <span className="rounded-full bg-blue-500/15 px-2 py-0.5 text-[10px] font-bold uppercase text-blue-500">
                                  Active Version
                                </span>
                              )}
                              <span className="font-mono text-[11px] text-muted">
                                {new Date(rev.created_at).toLocaleString()}
                              </span>
                            </div>
                            <p className="font-semibold">
                              Instruction: <span className="font-normal text-muted">{rev.manager_instruction || "Parameter update"}</span>
                            </p>
                          </div>

                          {!isLatest && (
                            <button
                              type="button"
                              disabled={busyKey === rev.revision_id}
                              onClick={() => handleRestore(detail.id, rev.revision_id, rev.revision_number)}
                              className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-blue-500/40 bg-blue-600/15 px-3 py-1 text-xs font-semibold text-blue-600 dark:text-blue-300 hover:bg-blue-600/25 cursor-pointer"
                            >
                              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>{busyKey === rev.revision_id ? "Restoring..." : `Restore v${rev.revision_number}`}</span>
                            </button>
                          )}
                        </div>

                        <div className="grid gap-2 sm:grid-cols-4">
                          <div className="rounded-lg bg-[var(--bg-canvas)] px-3 py-2">
                            <span className="text-muted block">Budget Transition</span>
                            <span className="font-mono font-bold">
                              {formatINR(rev.previous_budget_inr)} → {formatINR(rev.new_budget_inr)}
                            </span>
                          </div>
                          <div className="rounded-lg bg-[var(--bg-canvas)] px-3 py-2">
                            <span className="text-muted block">Views Before → After</span>
                            <span className="font-mono font-bold">
                              {formatCountCompact(cs.previous_views_median ?? 0)} → {formatCountCompact(cs.new_views_median ?? 0)}
                            </span>
                          </div>
                          <div className="rounded-lg bg-[var(--bg-canvas)] px-3 py-2">
                            <span className="text-muted block">Eng. Before → After</span>
                            <span className="font-mono font-bold">
                              {formatCountCompact(cs.previous_engagements_median ?? 0)} → {formatCountCompact(cs.new_engagements_median ?? 0)}
                            </span>
                          </div>
                          <div className="rounded-lg bg-[var(--bg-canvas)] px-3 py-2">
                            <span className="text-muted block">Roster Diff</span>
                            <span className="font-mono font-bold">
                              +{cs.added_creators?.length ?? 0} added / -{cs.removed_creators?.length ?? 0} removed
                            </span>
                          </div>
                        </div>

                        {cs.tradeoff_notes?.length > 0 && (
                          <ul className="text-[11px] text-muted space-y-0.5">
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
            </div>
          )}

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
