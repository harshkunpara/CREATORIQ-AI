"use client";

import { useEffect, useState } from "react";
import { ShieldAlert } from "lucide-react";
import { RiskBadge } from "@/components/ui/RiskBadge";
import { api } from "@/lib/api";
import { formatCountCompact } from "@/lib/formatters";
import type { AuditorResponse } from "@/lib/types";

export function CampaignAuditView({ onInspectCreator }: { onInspectCreator: (id: string) => void }) {
  const [data, setData] = useState<AuditorResponse | null>(null);
  const [niche, setNiche] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await api.runAuditor(niche || undefined, 40);
        if (active) setData(res);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [niche]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Campaign Authenticity &amp; Suitability Audit</h1>
          <p className="text-sm text-muted mt-0.5">
            Isolation Forest multivariate anomaly screening and peer-normalized z-score diagnostics.
          </p>
        </div>
        <div>
          <label htmlFor="audit-niche-select" className="visually-hidden">
            Filter audit by niche
          </label>
          <select
            id="audit-niche-select"
            value={niche}
            onChange={(e) => setNiche(e.target.value)}
            className="min-h-10 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-sm"
          >
            <option value="">All Niches</option>
            <option value="Skincare & Beauty">Skincare &amp; Beauty</option>
            <option value="College & Youth Lifestyle">College &amp; Youth Lifestyle</option>
            <option value="Tech & Gadgets">Tech &amp; Gadgets</option>
            <option value="Fitness & Wellness">Fitness &amp; Wellness</option>
            <option value="Education & Career">Education &amp; Career</option>
          </select>
        </div>
      </div>

      {data && (
        <>
          <div className="surface-card border-amber-500/35 bg-amber-500/5 p-4 flex items-start gap-3 text-xs">
            <ShieldAlert className="h-5 w-5 text-amber-500 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <p className="font-bold text-amber-600 dark:text-amber-300">Methodological Safeguard: Risk Signal ≠ Proof of Fraud</p>
              <p className="text-muted mt-0.5">{data.disclaimer}</p>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {Object.entries(data.summary_counts).map(([label, count]) => (
              <div key={label} className="surface-card p-4 space-y-2">
                <RiskBadge label={label} />
                <p className="text-2xl font-extrabold font-mono">{count.toLocaleString("en-IN")}</p>
                <p className="text-xs text-muted">Creators across dataset</p>
              </div>
            ))}
          </div>

          <div className="surface-card overflow-hidden">
            <div className="table-region" tabIndex={0} role="region" aria-label="Campaign auditor screening records">
              <table className="w-full text-left text-xs">
                <thead className="bg-[var(--bg-elevated)] text-muted">
                  <tr>
                    <th scope="col" className="px-4 py-3 font-semibold">Creator ID</th>
                    <th scope="col" className="px-4 py-3 font-semibold">Niche (Posts)</th>
                    <th scope="col" className="px-4 py-3 font-semibold">Median Views</th>
                    <th scope="col" className="px-4 py-3 font-semibold">Consistency</th>
                    <th scope="col" className="px-4 py-3 font-semibold">Peer ER Z / Spike</th>
                    <th scope="col" className="px-4 py-3 font-semibold">Risk Signal</th>
                    <th scope="col" className="px-4 py-3 font-semibold">Evidence Summary</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {loading ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-8 text-center text-muted">
                        Running Isolation Forest screening...
                      </td>
                    </tr>
                  ) : (
                    data.records.map((r) => (
                      <tr key={r.creator_id} className="hover:bg-[var(--bg-elevated)]/40">
                        <td className="px-4 py-3 font-mono font-bold">
                          <button type="button" onClick={() => onInspectCreator(r.creator_id)} className="text-blue-500 hover:underline cursor-pointer">
                            {r.creator_id}
                          </button>
                        </td>
                        <td className="px-4 py-3">
                          {r.primary_niche} <span className="text-muted">({r.post_count})</span>
                        </td>
                        <td className="px-4 py-3 font-mono">{formatCountCompact(r.median_views)}</td>
                        <td className="px-4 py-3 font-mono font-bold">{r.consistency_score}/100</td>
                        <td className="px-4 py-3 font-mono">
                          {r.eng_rate_peer_z >= 0 ? "+" : ""}
                          {r.eng_rate_peer_z}σ · {r.max_to_median_ratio}x
                        </td>
                        <td className="px-4 py-3">
                          <RiskBadge label={r.auditor_risk_label} />
                        </td>
                        <td className="px-4 py-3 max-w-md text-muted">{r.signals[0]}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
