"use client";

import { useEffect, useState } from "react";
import { ShieldAlert } from "lucide-react";
import { RiskBadge } from "@/components/ui/RiskBadge";
import { ErrorAlert, SectionHeader, SkeletonCard, SkeletonTable, SurfaceCard } from "@/components/ui/SurfaceCard";
import { api } from "@/lib/api";
import { formatCountCompact } from "@/lib/formatters";
import type { AuditorResponse } from "@/lib/types";

export function CampaignAuditView({ onInspectCreator }: { onInspectCreator: (id: string) => void }) {
  const [data, setData] = useState<AuditorResponse | null>(null);
  const [niche, setNiche] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await api.runAuditor(niche || undefined, 40);
        if (!active) return;
        setData(res);
        setErrorMsg(null);
      } catch (err) {
        if (active) setErrorMsg(err instanceof Error ? err.message : "Failed to run Campaign Auditor screening.");
      }
    })();
    return () => {
      active = false;
    };
  }, [niche, reloadNonce]);

  return (
    <div className="space-y-6">
      <SectionHeader
        eyebrow="Authenticity & Suitability"
        title="Campaign Authenticity & Suitability Audit"
        description="Isolation Forest multivariate anomaly screening and peer-normalized z-score diagnostics."
        action={
          <div>
            <label htmlFor="audit-niche-select" className="visually-hidden">
              Filter audit by niche
            </label>
            <select
              id="audit-niche-select"
              value={niche}
              onChange={(e) => setNiche(e.target.value)}
              className="saas-input min-h-9 px-3 text-sm"
            >
              <option value="">All Niches</option>
              <option value="Skincare & Beauty">Skincare &amp; Beauty</option>
              <option value="College & Youth Lifestyle">College &amp; Youth Lifestyle</option>
              <option value="Tech & Gadgets">Tech &amp; Gadgets</option>
              <option value="Fitness & Wellness">Fitness &amp; Wellness</option>
              <option value="Education & Career">Education &amp; Career</option>
            </select>
          </div>
        }
      />

      {errorMsg && (
        <ErrorAlert
          title="Campaign Auditor Error"
          message={errorMsg}
          onRetry={() => setReloadNonce((n) => n + 1)}
        />
      )}

      {!data ? (
        <div className="space-y-5">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <SkeletonCard rows={1} />
            <SkeletonCard rows={1} />
            <SkeletonCard rows={1} />
            <SkeletonCard rows={1} />
          </div>
          <SkeletonTable rows={6} />
        </div>
      ) : (
        <>
          <div className="surface-card border-amber-200 bg-amber-50/40 p-4 flex items-start gap-3 text-xs">
            <ShieldAlert className="h-4.5 w-4.5 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <p className="font-semibold text-amber-900">
                Methodological Safeguard: Risk Signal ≠ Proof of Fraud
              </p>
              <p className="text-slate-700 mt-0.5 leading-relaxed">{data.disclaimer}</p>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {Object.entries(data.summary_counts).map(([label, count]) => (
              <SurfaceCard key={label} padding="p-4" className="space-y-2">
                <RiskBadge label={label} />
                <p className="text-2xl font-semibold font-mono text-slate-900 tabular-nums">
                  {count.toLocaleString("en-IN")}
                </p>
                <p className="text-xs text-slate-500">Creators across dataset</p>
              </SurfaceCard>
            ))}
          </div>

          <div className="surface-card overflow-hidden">
            <div className="table-region" tabIndex={0} role="region" aria-label="Campaign auditor screening records">
              <table className="w-full text-left text-xs">
                <thead className="text-slate-600">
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
                <tbody className="divide-y divide-slate-200">
                  {data.records.map((r) => (
                    <tr key={r.creator_id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="px-4 py-3 font-mono font-semibold">
                        <button
                          type="button"
                          onClick={() => onInspectCreator(r.creator_id)}
                          className="text-indigo-600 hover:underline cursor-pointer"
                        >
                          {r.creator_id}
                        </button>
                      </td>
                      <td className="px-4 py-3 text-slate-800">
                        {r.primary_niche} <span className="text-slate-500">({r.post_count})</span>
                      </td>
                      <td className="px-4 py-3 font-mono tabular-nums text-slate-900">
                        {formatCountCompact(r.median_views)}
                      </td>
                      <td className="px-4 py-3 font-mono font-semibold tabular-nums text-slate-900">
                        {r.consistency_score}/100
                      </td>
                      <td className="px-4 py-3 font-mono tabular-nums text-slate-700">
                        {r.eng_rate_peer_z >= 0 ? "+" : ""}
                        {r.eng_rate_peer_z}σ · {r.max_to_median_ratio}x
                      </td>
                      <td className="px-4 py-3">
                        <RiskBadge label={r.auditor_risk_label} />
                      </td>
                      <td className="px-4 py-3 max-w-md text-slate-600">{r.signals[0]}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
