"use client";

import { useState } from "react";
import { AlertCircle, ArrowRight, Bot, CheckCircle2, Loader2, Play, ShieldAlert, Sparkles } from "lucide-react";
import { formatCountCompact, formatINR } from "@/lib/formatters";
import type { CampaignPlan, ExtractedCampaignConstraints, ObjectiveType } from "@/lib/types";
import type { WorkspaceTabId } from "./SidebarNav";
import { ModalDialog } from "@/components/ui/ModalDialog";

const PRESET_BRIEFS = [
  {
    label: "Sunscreen · College Students · ₹10L",
    prompt:
      "We are launching a sunscreen brand for college students. Our target audience is 18–25 years old. We have a marketing budget of ₹10,00,000 and want maximum authentic engagement.",
  },
  {
    label: "Student EdTech App · ₹6L · Balanced",
    prompt:
      "Promote a new AI exam prep and coding upskilling app for engineering students aged 18-24 across India with a ₹6,00,000 budget seeking balanced reach and high authentic comments.",
  },
  {
    label: "Clean Protein & Fitness Drink · ₹15L",
    prompt:
      "Launch a clean plant-based protein drink for young gym-goers aged 20-30 in metro cities with ₹15,00,000 budget targeting maximum authentic engagement.",
  },
];

interface CommandCenterViewProps {
  promptText: string;
  onChangePrompt: (v: string) => void;
  activePlan: CampaignPlan | null;
  onPlanGenerated: (plan: CampaignPlan) => void;
  onPlanApproved: (plan: CampaignPlan) => void;
  onNavigate: (tab: WorkspaceTabId) => void;
  onRunAnalyze: (prompt: string, budgetOverride?: number) => Promise<ExtractedCampaignConstraints>;
  onRunGenerate: (payload: {
    prompt: string;
    budget_inr?: number;
    objective_type?: ObjectiveType;
    max_creator_share_pct?: number;
    risk_tolerance?: "strict" | "moderate" | "permissive";
  }) => Promise<CampaignPlan>;
  onApproveCampaign: (campaignId: string, approvedBy: string, note: string) => Promise<CampaignPlan>;
}

export function CommandCenterView({
  promptText,
  onChangePrompt,
  activePlan,
  onPlanGenerated,
  onPlanApproved,
  onNavigate,
  onRunAnalyze,
  onRunGenerate,
  onApproveCampaign,
}: CommandCenterViewProps) {
  const [constraintsPreview, setConstraintsPreview] = useState<ExtractedCampaignConstraints | null>(null);
  const [clarifyBudget, setClarifyBudget] = useState<string>("1000000");
  const [maxSharePct, setMaxSharePct] = useState<number>(35);
  const [riskTolerance, setRiskTolerance] = useState<"strict" | "moderate" | "permissive">("moderate");
  const [busyStage, setBusyStage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [approveOpen, setApproveOpen] = useState(false);
  const [approverName, setApproverName] = useState("Marketing Lead");
  const [approvalNote, setApprovalNote] = useState("Verified ML forecasts, risk gates, and INR budget allocation.");
  const [approving, setApproving] = useState(false);

  const handleSubmitBrief = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (promptText.trim().length < 8) {
      setErrorMsg("Please describe your campaign product, audience, and goal in at least 8 characters.");
      return;
    }

    try {
      setBusyStage("Understanding campaign constraints (NLU)...");
      const analyzed = await onRunAnalyze(promptText);
      setConstraintsPreview(analyzed);

      // Ask clarification ONLY when missing info materially changes the recommendation
      if (analyzed.clarification_needed && !analyzed.budget_explicitly_provided) {
        setBusyStage(null);
        return;
      }

      setBusyStage("Running Trend Scout, Influencer Intel ML & Campaign Auditor + MILP Optimizer...");
      const plan = await onRunGenerate({
        prompt: promptText,
        max_creator_share_pct: maxSharePct,
        risk_tolerance: riskTolerance,
      });
      onPlanGenerated(plan);
      setConstraintsPreview(plan.constraints);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to generate campaign plan.");
    } finally {
      setBusyStage(null);
    }
  };

  const handleConfirmClarification = async () => {
    setErrorMsg(null);
    const parsedBudget = Math.max(25000, Number(clarifyBudget) || 1000000);
    try {
      setBusyStage("Running 3 AI Agents & MILP Optimizer with confirmed constraints...");
      const plan = await onRunGenerate({
        prompt: promptText,
        budget_inr: parsedBudget,
        max_creator_share_pct: maxSharePct,
        risk_tolerance: riskTolerance,
      });
      onPlanGenerated(plan);
      setConstraintsPreview(plan.constraints);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to generate campaign plan.");
    } finally {
      setBusyStage(null);
    }
  };

  const handleConfirmApprove = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePlan?.campaign_id) return;
    setApproving(true);
    try {
      const updated = await onApproveCampaign(activePlan.campaign_id, approverName, approvalNote);
      onPlanApproved(updated);
      setApproveOpen(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to approve plan.");
    } finally {
      setApproving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">AI Campaign Command Center</h1>
        <p className="text-sm text-muted mt-0.5">
          Describe your campaign objective in plain language. Three specialist agents + MILP optimization synthesize an
          explainable, adjustable INR strategy.
        </p>
      </div>

      {/* Natural Language Prompt Card */}
      <form onSubmit={handleSubmitBrief} className="surface-card p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label htmlFor="campaign-prompt" className="text-sm font-bold">
            Campaign Objective &amp; Constraints
          </label>
          <div className="flex flex-wrap gap-1.5">
            {PRESET_BRIEFS.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => {
                  onChangePrompt(p.prompt);
                  setConstraintsPreview(null);
                }}
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1 text-xs font-medium hover:border-blue-500/60 cursor-pointer"
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <textarea
          id="campaign-prompt"
          name="prompt"
          rows={3}
          required
          minLength={8}
          value={promptText}
          onChange={(e) => onChangePrompt(e.target.value)}
          placeholder="Example: We are launching a sunscreen brand for college students aged 18-25 with a ₹10,00,000 budget..."
          className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5 text-sm leading-relaxed"
        />

        {/* Compact Policy Controls */}
        <div className="grid gap-4 sm:grid-cols-3 pt-1">
          <div>
            <label htmlFor="max-share-select" className="block text-xs font-semibold text-muted mb-1">
              Anti-Concentration Cap
            </label>
            <select
              id="max-share-select"
              value={maxSharePct}
              onChange={(e) => setMaxSharePct(Number(e.target.value))}
              className="w-full min-h-10 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 text-sm"
            >
              <option value={25}>Max 25% per creator</option>
              <option value={35}>Max 35% per creator (Recommended)</option>
              <option value={50}>Max 50% per creator</option>
              <option value={100}>No single-creator cap</option>
            </select>
          </div>

          <div>
            <label htmlFor="risk-tol-select" className="block text-xs font-semibold text-muted mb-1">
              Campaign Auditor Risk Policy
            </label>
            <select
              id="risk-tol-select"
              value={riskTolerance}
              onChange={(e) => setRiskTolerance(e.target.value as "strict" | "moderate" | "permissive")}
              className="w-full min-h-10 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 text-sm"
            >
              <option value="strict">Strict (Exclude Elevated &amp; Insufficient)</option>
              <option value="moderate">Moderate (Exclude High Risk Signals)</option>
              <option value="permissive">Permissive (Discount Risk Signals)</option>
            </select>
          </div>

          <div className="flex items-end">
            <button
              type="submit"
              disabled={Boolean(busyStage)}
              className="w-full min-h-10 inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-5 py-2 text-sm font-bold text-white shadow-md hover:opacity-95 disabled:opacity-60 cursor-pointer"
            >
              {busyStage ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Analyzing...</span>
                </>
              ) : (
                <>
                  <Play className="h-4 w-4" aria-hidden="true" />
                  <span>Analyze &amp; Generate Plan</span>
                </>
              )}
            </button>
          </div>
        </div>

        {busyStage && (
          <div role="status" className="flex items-center gap-2 rounded-xl border border-blue-500/35 bg-blue-500/10 px-4 py-2.5 text-xs font-semibold text-blue-600 dark:text-blue-300">
            <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />
            <span>{busyStage}</span>
          </div>
        )}

        {errorMsg && (
          <div role="alert" className="flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs font-semibold text-rose-600 dark:text-rose-300">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{errorMsg}</span>
          </div>
        )}
      </form>

      {/* Targeted Clarification Panel (shown ONLY when essential budget/domain info is missing) */}
      {constraintsPreview?.clarification_needed && !busyStage && (!activePlan || activePlan.constraints.campaign_title !== constraintsPreview.campaign_title) && (
        <div className="surface-card border-amber-500/40 p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold text-amber-600 dark:text-amber-300">
            <AlertCircle className="h-4 w-4" aria-hidden="true" />
            <span>Quick Clarification Needed (Materially Affects Creator Selection)</span>
          </div>
          <ul className="text-sm text-muted space-y-1">
            {constraintsPreview.clarification_questions.map((q) => (
              <li key={q}>• {q}</li>
            ))}
          </ul>
          <div className="flex flex-wrap items-end gap-3 pt-1">
            <div>
              <label htmlFor="clarify-budget-input" className="block text-xs font-semibold text-muted mb-1">
                Confirm Budget (INR ₹)
              </label>
              <input
                id="clarify-budget-input"
                type="number"
                min={25000}
                step={25000}
                value={clarifyBudget}
                onChange={(e) => setClarifyBudget(e.target.value)}
                className="min-h-10 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 text-sm font-mono"
              />
            </div>
            <button
              type="button"
              onClick={handleConfirmClarification}
              className="min-h-10 rounded-xl bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-500 cursor-pointer"
            >
              Confirm &amp; Run 3 AI Agents
            </button>
          </div>
        </div>
      )}

      {/* Generated Campaign Intelligence Output */}
      {activePlan && (
        <div className="space-y-6">
          {/* NLU Extracted Constraints + Status */}
          <div className="surface-card p-6 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-xl font-bold">{activePlan.constraints.campaign_title}</h2>
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-xs font-bold uppercase ${
                      activePlan.status === "approved"
                        ? "border-emerald-500/40 bg-emerald-500/12 text-emerald-600 dark:text-emerald-300"
                        : "border-blue-500/40 bg-blue-500/12 text-blue-600 dark:text-blue-300"
                    }`}
                  >
                    {activePlan.status} · v{activePlan.revision_number}
                  </span>
                  <span className="rounded-md bg-[var(--bg-elevated)] px-2 py-0.5 text-[11px] font-mono text-muted">
                    NLU: {activePlan.constraints.llm_mode}
                  </span>
                </div>
                <p className="text-sm text-muted">{activePlan.executive_summary}</p>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => onNavigate("optimizer")}
                  className="min-h-10 rounded-xl border border-[var(--border-subtle)] px-4 py-2 text-xs font-semibold hover:border-blue-500/60 cursor-pointer"
                >
                  Edit / Recalculate Budget
                </button>
                <button
                  type="button"
                  onClick={() => setApproveOpen(true)}
                  disabled={activePlan.status === "approved"}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-55 cursor-pointer"
                >
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  <span>{activePlan.status === "approved" ? "Plan Approved" : "Approve Campaign Plan"}</span>
                </button>
              </div>
            </div>

            {/* Extracted Constraint Chips */}
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5 text-xs">
              <div className="surface-elevated p-3">
                <span className="text-muted block">Target Audience</span>
                <span className="font-bold mt-0.5 block">{activePlan.constraints.target_audience}</span>
              </div>
              <div className="surface-elevated p-3">
                <span className="text-muted block">Objective</span>
                <span className="font-bold mt-0.5 block capitalize">{activePlan.constraints.objective_type}</span>
              </div>
              <div className="surface-elevated p-3">
                <span className="text-muted block">Aligned Niches</span>
                <span className="font-bold mt-0.5 block">{activePlan.constraints.relevant_niches.join(", ")}</span>
              </div>
              <div className="surface-elevated p-3">
                <span className="text-muted block">Budget Allocated</span>
                <span className="font-bold font-mono mt-0.5 block">
                  {formatINR(activePlan.total_allocated_inr)} / {formatINR(activePlan.total_budget_inr)}
                </span>
              </div>
              <div className="surface-elevated p-3">
                <span className="text-muted block">80% Forecast Range</span>
                <span className="font-bold font-mono mt-0.5 block">
                  {formatCountCompact(activePlan.expected_views_low80)} – {formatCountCompact(activePlan.expected_views_high80)} views
                </span>
              </div>
            </div>
          </div>

          {/* Three Agent Activity Visualization */}
          <div className="grid gap-4 lg:grid-cols-3">
            {activePlan.agent_traces.map((trace) => (
              <div key={trace.agent_name} className="surface-card p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Bot className="h-4 w-4 text-blue-500" aria-hidden="true" />
                    <h3 className="text-sm font-bold">{trace.agent_name}</h3>
                  </div>
                  <span className="rounded-md bg-[var(--bg-elevated)] px-2 py-0.5 text-[11px] font-mono text-muted">
                    {trace.duration_ms}ms
                  </span>
                </div>
                <p className="text-xs font-medium">{trace.summary}</p>
                <ul className="space-y-1 text-xs text-muted">
                  {trace.key_signals.map((sig, i) => (
                    <li key={i}>• {sig}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          {/* Conflict Resolution Log */}
          {activePlan.conflict_resolutions.length > 0 && (
            <div className="surface-card p-6 space-y-3">
              <div className="flex items-center gap-2">
                <ShieldAlert className="h-5 w-5 text-amber-500" aria-hidden="true" />
                <h3 className="text-base font-bold">Multi-Agent Conflict Arbitration</h3>
              </div>
              <p className="text-xs text-muted">
                Cases where Trend Scout or Influencer Intel predicted strong performance, but Campaign Auditor flagged risk signals:
              </p>
              <div className="grid gap-3 md:grid-cols-3">
                {activePlan.conflict_resolutions.map((c) => (
                  <div key={c.creator_id} className="surface-elevated p-4 space-y-1.5 text-xs">
                    <p className="font-bold font-mono text-blue-500">{c.creator_id}</p>
                    <p>
                      <span className="font-semibold">Trend:</span> {c.trend_signal}
                    </p>
                    <p>
                      <span className="font-semibold">Intel:</span> {c.intel_signal}
                    </p>
                    <p className="text-amber-600 dark:text-amber-300">
                      <span className="font-semibold">Auditor:</span> {c.auditor_signal}
                    </p>
                    <p className="pt-1 border-t border-[var(--border-subtle)] font-semibold">{c.final_resolution}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Quick Action Footer */}
          <div className="flex flex-wrap items-center justify-between gap-3 surface-elevated p-4 text-xs">
            <span className="text-muted">{activePlan.commercial_pricing_disclaimer}</span>
            <button
              type="button"
              onClick={() => onNavigate("recommendations")}
              className="inline-flex items-center gap-1.5 font-bold text-blue-500 hover:underline cursor-pointer"
            >
              <span>Review {activePlan.selected_creators.length} Recommended Creators &amp; Rejected Alternatives</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {/* Native <dialog> Plan Approval Modal */}
      <ModalDialog open={approveOpen} onClose={() => setApproveOpen(false)} title="Approve Campaign Strategy Plan">
        <form onSubmit={handleConfirmApprove} className="space-y-4">
          <p className="text-sm text-muted">
            Approving locks Revision v{activePlan?.revision_number || 1} ({formatINR(activePlan?.total_allocated_inr || 0)} across{" "}
            {activePlan?.selected_creators.length || 0} creators) in Campaign History and unlocks final PDF/CSV export.
          </p>
          <div>
            <label htmlFor="approver-name" className="block text-xs font-semibold mb-1">
              Approver Name / Role
            </label>
            <input
              id="approver-name"
              type="text"
              required
              value={approverName}
              onChange={(e) => setApproverName(e.target.value)}
              className="w-full min-h-10 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 text-sm"
            />
          </div>
          <div>
            <label htmlFor="approval-note" className="block text-xs font-semibold mb-1">
              Decision Note
            </label>
            <textarea
              id="approval-note"
              rows={2}
              value={approvalNote}
              onChange={(e) => setApprovalNote(e.target.value)}
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setApproveOpen(false)}
              className="min-h-10 rounded-xl border border-[var(--border-subtle)] px-4 py-2 text-sm font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={approving}
              className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2 text-sm font-bold text-white hover:bg-emerald-500 cursor-pointer"
            >
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              <span>{approving ? "Approving..." : "Confirm Approval"}</span>
            </button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
