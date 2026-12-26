"use client";

import { useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  ArrowRightLeft,
  ListChecks,
  CheckCircle2,
  Loader2,
  MessageSquareText,
  Play,
  ShieldAlert,
  Check,
} from "lucide-react";
import { ModalDialog } from "@/components/ui/ModalDialog";
import { Badge, Button, SectionHeader, SurfaceCard } from "@/components/ui/SurfaceCard";
import { formatCountCompact, formatINR } from "@/lib/formatters";
import type {
  CampaignNLReviseResponse,
  CampaignPlan,
  ExtractedCampaignConstraints,
  ObjectiveType,
  PlanDiffSummary,
} from "@/lib/types";
import type { WorkspaceTabId } from "./SidebarNav";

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

const REVISION_QUICK_PROMPTS = [
  "Reduce budget to ₹6,00,000",
  "Show what happens if budget is reduced by 20%",
  "Allocate more budget to skincare creators",
  "Prioritize engagement instead of reach",
  "Replace the first creator with a better alternative",
  "Explain why the top creator was selected",
];

interface CommandCenterViewProps {
  promptText: string;
  onChangePrompt: (v: string) => void;
  activePlan: CampaignPlan | null;
  lastDiff: PlanDiffSummary | null;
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
  onRunNLRevise: (instruction: string) => Promise<CampaignNLReviseResponse>;
  onApproveCampaign: (campaignId: string, approvedBy: string, note: string) => Promise<CampaignPlan>;
}

export function CommandCenterView({
  promptText,
  onChangePrompt,
  activePlan,
  lastDiff,
  onPlanGenerated,
  onPlanApproved,
  onNavigate,
  onRunAnalyze,
  onRunGenerate,
  onRunNLRevise,
  onApproveCampaign,
}: CommandCenterViewProps) {
  const [constraintsPreview, setConstraintsPreview] = useState<ExtractedCampaignConstraints | null>(null);
  const [clarifyBudget, setClarifyBudget] = useState<string>("1000000");
  const [maxSharePct, setMaxSharePct] = useState<number>(35);
  const [riskTolerance, setRiskTolerance] = useState<"strict" | "moderate" | "permissive">("moderate");
  const [busyStage, setBusyStage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Natural Language Campaign Revision Copilot state
  const [revInstruction, setRevInstruction] = useState("");
  const [revBusy, setRevBusy] = useState(false);
  const [revError, setRevError] = useState<string | null>(null);
  const [lastNLResp, setLastNLResp] = useState<CampaignNLReviseResponse | null>(null);

  const [approveOpen, setApproveOpen] = useState(false);
  const [approverName, setApproverName] = useState("Marketing Lead");
  const [approvalNote, setApprovalNote] = useState("Verified ML forecasts, risk gates, and INR budget allocation.");
  const [approving, setApproving] = useState(false);

  const handleSubmitBrief = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setLastNLResp(null);
    if (promptText.trim().length < 8) {
      setErrorMsg("Please describe your campaign product, audience, and goal in at least 8 characters.");
      return;
    }

    try {
      setBusyStage("Understanding campaign constraints (NLU)...");
      const analyzed = await onRunAnalyze(promptText);
      setConstraintsPreview(analyzed);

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
    setLastNLResp(null);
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

  const handleSubmitRevision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePlan) return;
    setRevError(null);
    const cleaned = revInstruction.trim();
    if (cleaned.length < 3) {
      setRevError("Enter a follow-up revision instruction or question (e.g., 'Reduce budget to ₹6,00,000').");
      return;
    }

    setRevBusy(true);
    try {
      const resp = await onRunNLRevise(cleaned);
      setLastNLResp(resp);
      if (resp.action_type === "recalculate") {
        setRevInstruction("");
      }
    } catch (err) {
      setRevError(err instanceof Error ? err.message : "Natural-language campaign revision failed.");
    } finally {
      setRevBusy(false);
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

  const summary = activePlan?.decision_summary;

  return (
    <div className="space-y-6">
      <SectionHeader
        eyebrow="Campaign planning"
        title="Campaign workspace"
        description="Describe your campaign objective, then refine, question, and optimize your creator portfolio in natural language."
      />

      {/* Initial Natural Language Campaign Brief */}
      <form onSubmit={handleSubmitBrief} className="brief-editor surface-card p-6 space-y-4">
        <div className="brief-heading">
          <label htmlFor="campaign-prompt" className="text-sm font-semibold text-slate-900">
            Campaign brief
          </label>
          <div className="brief-presets">
            <span className="brief-presets-label">Sample briefs</span>
            <div className="flex flex-wrap gap-1.5">
            {PRESET_BRIEFS.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => {
                  onChangePrompt(p.prompt);
                  setConstraintsPreview(null);
                }}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-indigo-300 hover:bg-indigo-50/50 hover:text-indigo-700 transition-colors cursor-pointer"
              >
                {p.label}
              </button>
            ))}
            </div>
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
          className="saas-input w-full p-3.5 text-sm leading-relaxed"
        />

        <div className="brief-controls grid gap-4 sm:grid-cols-3 pt-1">
          <div>
            <label htmlFor="max-share-select" className="block text-xs font-medium text-slate-600 mb-1.5">
              Anti-Concentration Cap
            </label>
            <select
              id="max-share-select"
              value={maxSharePct}
              onChange={(e) => setMaxSharePct(Number(e.target.value))}
              className="saas-input w-full min-h-10 px-3 text-sm"
            >
              <option value={25}>Max 25% per creator</option>
              <option value={35}>Max 35% per creator (Recommended)</option>
              <option value={50}>Max 50% per creator</option>
              <option value={100}>No single-creator cap</option>
            </select>
          </div>

          <div>
            <label htmlFor="risk-tol-select" className="block text-xs font-medium text-slate-600 mb-1.5">
              Campaign Auditor Risk Policy
            </label>
            <select
              id="risk-tol-select"
              value={riskTolerance}
              onChange={(e) => setRiskTolerance(e.target.value as "strict" | "moderate" | "permissive")}
              className="saas-input w-full min-h-10 px-3 text-sm"
            >
              <option value="strict">Strict (Exclude Elevated &amp; Insufficient)</option>
              <option value="moderate">Moderate (Exclude High Risk Signals)</option>
              <option value="permissive">Permissive (Discount Risk Signals)</option>
            </select>
          </div>

          <div className="flex items-end">
            <Button type="submit" variant="primary" size="md" disabled={Boolean(busyStage)} className="w-full min-h-10">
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
            </Button>
          </div>
        </div>

        {busyStage && (
          <div
            role="status"
            className="flex items-center gap-2.5 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-xs font-medium text-indigo-800"
          >
            <Loader2 className="h-4 w-4 animate-spin shrink-0 text-indigo-600" aria-hidden="true" />
            <span>{busyStage}</span>
          </div>
        )}

        {errorMsg && (
          <div
            role="alert"
            className="flex items-center gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800"
          >
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
            <span>{errorMsg}</span>
          </div>
        )}
      </form>

      {/* Targeted Clarification Panel (Initial Brief) */}
      {constraintsPreview?.clarification_needed &&
        !busyStage &&
        (!activePlan || activePlan.constraints.campaign_title !== constraintsPreview.campaign_title) && (
          <div className="surface-card border-amber-200 bg-amber-50/40 p-5 space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-amber-800">
              <AlertCircle className="h-4 w-4 text-amber-600" aria-hidden="true" />
              <span>Quick Clarification Needed (Materially Affects Creator Selection)</span>
            </div>
            <ul className="text-sm text-slate-700 space-y-1">
              {constraintsPreview.clarification_questions.map((q) => (
                <li key={q}>• {q}</li>
              ))}
            </ul>
            <div className="flex flex-wrap items-end gap-3 pt-1">
              <div>
                <label htmlFor="clarify-budget-input" className="block text-xs font-medium text-slate-600 mb-1">
                  Confirm Budget (INR ₹)
                </label>
                <input
                  id="clarify-budget-input"
                  type="number"
                  min={25000}
                  step={25000}
                  value={clarifyBudget}
                  onChange={(e) => setClarifyBudget(e.target.value)}
                  className="saas-input min-h-10 px-3 text-sm font-mono tabular-nums"
                />
              </div>
              <button
                type="button"
                onClick={handleConfirmClarification}
                className="min-h-10 rounded-lg bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-700 cursor-pointer transition-colors"
              >
                Confirm &amp; Run 3 AI Agents
              </button>
            </div>
          </div>
        )}

      {/* Active Plan Section */}
      {activePlan && (
        <div className="space-y-6">
          {/* Natural Language Revision Copilot */}
          <form onSubmit={handleSubmitRevision} className="surface-card border-indigo-200/80 ring-1 ring-indigo-50 p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-indigo-100 bg-indigo-50 text-indigo-600">
                  <MessageSquareText className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    2. Natural Language Campaign Revision Copilot
                  </h2>
                  <p className="text-xs text-slate-500">
                    Adjust budget, exclude/replace creators, emphasize niches, shift objective, or ask for grounded explanations.
                  </p>
                </div>
              </div>
              {activePlan.applied_excluded_creator_ids && activePlan.applied_excluded_creator_ids.length > 0 && (
                <Badge tone="rose">
                  Excluded: {activePlan.applied_excluded_creator_ids.join(", ")}
                </Badge>
              )}
            </div>

            <div className="flex flex-wrap gap-1.5">
              {REVISION_QUICK_PROMPTS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => setRevInstruction(q)}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:border-indigo-300 hover:bg-indigo-50/50 hover:text-indigo-700 transition-colors cursor-pointer"
                >
                  {q}
                </button>
              ))}
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <label htmlFor="nl-revision-input" className="visually-hidden">
                Follow-up campaign revision instruction
              </label>
              <input
                id="nl-revision-input"
                type="text"
                value={revInstruction}
                onChange={(e) => setRevInstruction(e.target.value)}
                placeholder="e.g., Reduce budget to ₹6,00,000 · Replace CR-IN-0001 · Allocate more budget to skincare creators · Explain why CR-IN-0001 was selected"
                className="saas-input flex-1 min-h-10 px-3.5 text-sm"
              />
              <Button type="submit" variant="primary" size="md" disabled={revBusy} className="min-h-10">
                {revBusy ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Check className="h-4 w-4" aria-hidden="true" />
                )}
                <span>{revBusy ? "Re-optimizing..." : "Apply Instruction"}</span>
              </Button>
            </div>

            {revError && (
              <div
                role="alert"
                className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-800"
              >
                <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
                <span>{revError}</span>
              </div>
            )}

            {lastNLResp && (
              <div className="surface-elevated p-4 space-y-2 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-indigo-700">
                    Copilot Interpretation ({lastNLResp.action_type}): {lastNLResp.interpretation_summary}
                  </span>
                  <span className="rounded bg-white px-2 py-0.5 border border-slate-200 font-mono text-[11px] text-slate-500">
                    {lastNLResp.llm_mode}
                  </span>
                </div>

                {lastNLResp.clarification_needed && lastNLResp.clarification_questions.length > 0 && (
                  <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-amber-800 space-y-1">
                    <p className="font-semibold">Clarification Required Before Re-Solving:</p>
                    {lastNLResp.clarification_questions.map((cq, idx) => (
                      <p key={idx}>• {cq}</p>
                    ))}
                  </div>
                )}

                {lastNLResp.answer_text && !lastNLResp.clarification_needed && (
                  <p className="leading-relaxed text-slate-700">{lastNLResp.answer_text}</p>
                )}
              </div>
            )}

            {/* Live Previous vs Updated Plan Diff Card */}
            {lastDiff && (
              <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-4 space-y-3 text-xs">
                <div className="flex items-center gap-2 font-semibold text-indigo-700">
                  <ArrowRightLeft className="h-4 w-4" aria-hidden="true" />
                  <span>Plan Revision Diff (Saved as v{activePlan.revision_number})</span>
                </div>
                <div className="grid gap-2.5 sm:grid-cols-4">
                  <div className="rounded-lg border border-slate-200 bg-white p-2.5">
                    <span className="text-slate-500 block">Budget Change</span>
                    <span className="font-mono font-semibold text-slate-900 tabular-nums">
                      {formatINR(lastDiff.previous_budget_inr)} → {formatINR(lastDiff.new_budget_inr)}
                    </span>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-white p-2.5">
                    <span className="text-slate-500 block">Predicted Views Shift</span>
                    <span className="font-mono font-semibold text-slate-900 tabular-nums">
                      {lastDiff.views_delta_median >= 0 ? "+" : ""}
                      {formatCountCompact(lastDiff.views_delta_median)}
                    </span>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-white p-2.5">
                    <span className="text-slate-500 block">Engagements Shift</span>
                    <span className="font-mono font-semibold text-slate-900 tabular-nums">
                      {lastDiff.engagements_delta_median >= 0 ? "+" : ""}
                      {formatCountCompact(lastDiff.engagements_delta_median)}
                    </span>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-white p-2.5">
                    <span className="text-slate-500 block">Roster Turnover</span>
                    <span className="font-mono font-semibold text-slate-900 tabular-nums">
                      +{lastDiff.added_creators.length} added / -{lastDiff.removed_creators.length} removed /{" "}
                      {lastDiff.retained_creators.length} kept
                    </span>
                  </div>
                </div>
                <ul className="text-[11px] text-slate-600 space-y-0.5">
                  {lastDiff.tradeoff_notes.map((n, i) => (
                    <li key={i}>• {n}</li>
                  ))}
                </ul>
              </div>
            )}
          </form>

          {/* Unified Professional Decision Summary */}
          <SurfaceCard className="space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
              <div className="space-y-1.5 max-w-3xl">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="indigo">Unified Decision Summary</Badge>
                  <h2 className="text-lg font-semibold text-slate-900">{activePlan.constraints.campaign_title}</h2>
                  <Badge tone={activePlan.status === "approved" ? "emerald" : "indigo"}>
                    {activePlan.status.toUpperCase()} · v{activePlan.revision_number}
                  </Badge>
                  <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-mono text-slate-600">
                    NLU: {activePlan.constraints.llm_mode}
                  </span>
                </div>
                <p className="text-sm text-slate-600 leading-relaxed pt-0.5">
                  {summary?.recommended_decision_headline || activePlan.executive_summary}
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                <Button variant="secondary" size="sm" onClick={() => onNavigate("history")}>
                  Revision History ({activePlan.revision_number})
                </Button>
                <Button variant="secondary" size="sm" onClick={() => onNavigate("optimizer")}>
                  Optimizer Controls
                </Button>
                <button
                  type="button"
                  onClick={() => setApproveOpen(true)}
                  disabled={activePlan.status === "approved"}
                  className="inline-flex min-h-8 items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-55 cursor-pointer transition-colors"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{activePlan.status === "approved" ? "Plan Approved" : "Approve Campaign Plan"}</span>
                </button>
              </div>
            </div>

            {/* Portfolio Outcome KPIs */}
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5 text-xs">
              <div className="surface-elevated p-3.5">
                <span className="text-slate-500 block">Total Budget Allocated</span>
                <span className="font-semibold font-mono text-slate-900 mt-1 block tabular-nums">
                  {formatINR(activePlan.total_allocated_inr)} / {formatINR(activePlan.total_budget_inr)}
                </span>
                <span className="text-[11px] text-slate-500">
                  {activePlan.budget_utilization_pct}% across {activePlan.selected_creators.length} creators
                </span>
              </div>
              <div className="surface-elevated p-3.5">
                <span className="text-slate-500 block">Expected Views (Median)</span>
                <span className="font-semibold font-mono text-slate-900 mt-1 block tabular-nums">
                  {formatCountCompact(activePlan.expected_views_median)}
                </span>
                <span className="text-[11px] text-slate-500">Objective: {activePlan.constraints.objective_type}</span>
              </div>
              <div className="surface-elevated p-3.5">
                <span className="text-slate-500 block">Expected Engagements</span>
                <span className="font-semibold font-mono text-slate-900 mt-1 block tabular-nums">
                  {formatCountCompact(activePlan.expected_engagements_median)}
                </span>
                <span className="text-[11px] text-emerald-600 font-semibold tabular-nums">
                  +{activePlan.authentic_engagement_lift_vs_most_followed_pct}% vs Most-Followed
                </span>
              </div>
              <div className="surface-elevated p-3.5">
                <span className="text-slate-500 block">80% CQR Uncertainty Band</span>
                <span className="font-semibold font-mono text-slate-900 mt-1 block tabular-nums">
                  {formatCountCompact(activePlan.expected_views_low80)} – {formatCountCompact(activePlan.expected_views_high80)}
                </span>
                <span className="text-[11px] text-slate-500 tabular-nums">
                  Avg consistency: {activePlan.avg_authentic_consistency_score}/100
                </span>
              </div>
              <div className="surface-elevated p-3.5">
                <span className="text-slate-500 block">Aligned Niches &amp; Audience</span>
                <span className="font-semibold text-slate-900 mt-1 block">
                  {activePlan.constraints.relevant_niches.slice(0, 2).join(", ")}
                </span>
                <span className="text-[11px] text-slate-500">{activePlan.constraints.target_audience}</span>
              </div>
            </div>

            {/* Synthesized Three-Agent Verdicts */}
            {summary && (
              <div className="grid gap-3 md:grid-cols-3 text-xs">
                <div className="rounded-xl border border-slate-200 border-t-2 border-t-indigo-600 bg-white p-4 space-y-1.5">
                  <p className="font-semibold text-indigo-700">Trend Scout — Niche Opportunity</p>
                  <p className="text-slate-600 leading-relaxed">{summary.trend_scout_verdict}</p>
                </div>
                <div className="rounded-xl border border-slate-200 border-t-2 border-t-violet-600 bg-white p-4 space-y-1.5">
                  <p className="font-semibold text-violet-700">Influencer Intel — ML &amp; CQR Forecast</p>
                  <p className="text-slate-600 leading-relaxed">{summary.influencer_intel_verdict}</p>
                  <p className="text-[11px] text-slate-500">{summary.uncertainty_statement}</p>
                </div>
                <div className="rounded-xl border border-slate-200 border-t-2 border-t-emerald-600 bg-white p-4 space-y-1.5">
                  <p className="font-semibold text-emerald-700">Campaign Auditor — Suitability Gate</p>
                  <p className="text-slate-600 leading-relaxed">{summary.campaign_auditor_verdict}</p>
                </div>
              </div>
            )}

            {/* Trade-Offs & Limitations Side by Side */}
            {summary && (
              <div className="grid gap-4 md:grid-cols-2 text-xs">
                <div className="surface-elevated p-4 space-y-1.5">
                  <p className="font-semibold text-slate-900">Important Portfolio Trade-Offs</p>
                  <ul className="space-y-1 text-slate-600 leading-relaxed">
                    {summary.key_tradeoffs.map((t, i) => (
                      <li key={i}>• {t}</li>
                    ))}
                  </ul>
                </div>
                <div className="rounded-xl border border-amber-200 bg-amber-50/40 p-4 space-y-1.5">
                  <p className="font-semibold text-amber-800">Forecast Risks &amp; Data Limitations</p>
                  <ul className="space-y-1 text-slate-700 leading-relaxed">
                    {summary.risks_and_limitations.map((r, i) => (
                      <li key={i}>• {r}</li>
                    ))}
                  </ul>
                </div>
              </div>
            )}
          </SurfaceCard>

          {/* Agent Telemetry Trace Cards */}
          <div className="grid gap-4 lg:grid-cols-3">
            {activePlan.agent_traces.map((trace) => (
              <SurfaceCard key={trace.agent_name} className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                      <ListChecks className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <h3 className="text-sm font-semibold text-slate-900">{trace.agent_name}</h3>
                  </div>
                  <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-mono text-slate-500 tabular-nums">
                    {trace.duration_ms}ms
                  </span>
                </div>
                <p className="text-xs font-medium text-slate-700">{trace.summary}</p>
                <ul className="space-y-1 text-xs text-slate-600">
                  {trace.key_signals.map((sig, i) => (
                    <li key={i}>• {sig}</li>
                  ))}
                </ul>
              </SurfaceCard>
            ))}
          </div>

          {/* Conflict Resolution Log */}
          {activePlan.conflict_resolutions.length > 0 && (
            <SurfaceCard className="space-y-3">
              <div className="flex items-center gap-2">
                <ShieldAlert className="h-4.5 w-4.5 text-amber-600" aria-hidden="true" />
                <h3 className="text-base font-semibold text-slate-900">Multi-Agent Conflict Arbitration</h3>
              </div>
              <p className="text-xs text-slate-600">
                Cases where Trend Scout or Influencer Intel predicted strong performance, but Campaign Auditor flagged risk signals:
              </p>
              <div className="grid gap-3 md:grid-cols-3">
                {activePlan.conflict_resolutions.map((c) => (
                  <div key={c.creator_id} className="surface-elevated p-4 space-y-1.5 text-xs">
                    <p className="font-semibold font-mono text-indigo-600">{c.creator_id}</p>
                    <p className="text-slate-600">
                      <span className="font-semibold text-slate-800">Trend:</span> {c.trend_signal}
                    </p>
                    <p className="text-slate-600">
                      <span className="font-semibold text-slate-800">Intel:</span> {c.intel_signal}
                    </p>
                    <p className="text-amber-800">
                      <span className="font-semibold">Auditor:</span> {c.auditor_signal}
                    </p>
                    <p className="pt-1.5 border-t border-slate-200 font-semibold text-slate-900">
                      {c.final_resolution}
                    </p>
                  </div>
                ))}
              </div>
            </SurfaceCard>
          )}

          {/* Quick Action Footer */}
          <div className="surface-elevated p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
            <span className="text-slate-500">{activePlan.commercial_pricing_disclaimer}</span>
            <button
              type="button"
              onClick={() => onNavigate("recommendations")}
              className="inline-flex items-center gap-1.5 font-semibold text-indigo-600 hover:text-indigo-700 cursor-pointer"
            >
              <span>Inspect {activePlan.selected_creators.length} Selected Creators &amp; Rejected Alternatives</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {/* Native <dialog> Plan Approval Modal */}
      <ModalDialog
        open={approveOpen}
        onClose={() => setApproveOpen(false)}
        title="Approve Campaign Strategy Plan"
        subtitle={`Locks Revision v${activePlan?.revision_number || 1} in Campaign History`}
      >
        <form onSubmit={handleConfirmApprove} className="space-y-4">
          <p className="text-sm text-slate-600 leading-relaxed">
            Approving locks Revision v{activePlan?.revision_number || 1} (
            <strong className="text-slate-900 tabular-nums">{formatINR(activePlan?.total_allocated_inr || 0)}</strong> across{" "}
            {activePlan?.selected_creators.length || 0} creators) in Campaign History and unlocks final PDF/CSV export.
          </p>
          <div>
            <label htmlFor="approver-name" className="block text-xs font-medium text-slate-700 mb-1.5">
              Approver Name / Role
            </label>
            <input
              id="approver-name"
              type="text"
              required
              value={approverName}
              onChange={(e) => setApproverName(e.target.value)}
              className="saas-input w-full min-h-10 px-3 text-sm"
            />
          </div>
          <div>
            <label htmlFor="approval-note" className="block text-xs font-medium text-slate-700 mb-1.5">
              Decision Note
            </label>
            <textarea
              id="approval-note"
              rows={2}
              value={approvalNote}
              onChange={(e) => setApprovalNote(e.target.value)}
              className="saas-input w-full p-3 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" size="md" onClick={() => setApproveOpen(false)}>
              Cancel
            </Button>
            <button
              type="submit"
              disabled={approving}
              className="inline-flex min-h-9 items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 cursor-pointer disabled:opacity-60"
            >
              <Check className="h-4 w-4" aria-hidden="true" />
              <span>{approving ? "Approving..." : "Confirm Approval"}</span>
            </button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
