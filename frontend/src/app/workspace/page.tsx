"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowUpRight, Menu } from "lucide-react";
import { BrandMark, BrandWordmark } from "@/components/ui/BrandMark";
import { ErrorAlert } from "@/components/ui/SurfaceCard";
import { useToast } from "@/components/ui/ToastProvider";
import { BudgetOptimizerView } from "@/components/workspace/BudgetOptimizerView";
import { CampaignAuditView } from "@/components/workspace/CampaignAuditView";
import { CampaignHistoryView } from "@/components/workspace/CampaignHistoryView";
import { CommandCenterView } from "@/components/workspace/CommandCenterView";
import { CreatorIntelView } from "@/components/workspace/CreatorIntelView";
import { DashboardView } from "@/components/workspace/DashboardView";
import { ModelEvalView } from "@/components/workspace/ModelEvalView";
import { RecommendationsView } from "@/components/workspace/RecommendationsView";
import { ReportsExportsView } from "@/components/workspace/ReportsExportsView";
import { SettingsView } from "@/components/workspace/SettingsView";
import { SidebarNav, WORKSPACE_MODULES, type WorkspaceTabId } from "@/components/workspace/SidebarNav";
import { TrendIntelView } from "@/components/workspace/TrendIntelView";
import { api } from "@/lib/api";
import { formatINR } from "@/lib/formatters";
import type { CampaignHistorySummary, CampaignPlan, ObjectiveType, PlanDiffSummary } from "@/lib/types";

const DEFAULT_PROMPT =
  "We are launching a sunscreen brand for college students. Our target audience is 18–25 years old. We have a marketing budget of ₹10,00,000 and want maximum authentic engagement.";

function WorkspaceShell() {
  const searchParams = useSearchParams();
  const { notify } = useToast();
  const initialTab = (searchParams.get("tab") as WorkspaceTabId) || "workspace";
  const initialPrompt = searchParams.get("prompt") || DEFAULT_PROMPT;

  const [activeTab, setActiveTab] = useState<WorkspaceTabId>(
    WORKSPACE_MODULES.some((m) => m.id === initialTab) ? initialTab : "workspace"
  );
  const [mobileOpen, setMobileOpen] = useState(false);

  const [promptText, setPromptText] = useState(initialPrompt);
  const [activePlan, setActivePlan] = useState<CampaignPlan | null>(null);
  const [lastDiff, setLastDiff] = useState<PlanDiffSummary | null>(null);
  const [selectedCreatorId, setSelectedCreatorId] = useState<string | null>(null);

  const [healthInfo, setHealthInfo] = useState<{
    total_creators_loaded: number;
    total_dedup_posts: number;
    primary_ml_model: string;
    database_backend: string;
  } | null>(null);
  const [history, setHistory] = useState<CampaignHistorySummary[]>([]);
  const [backendError, setBackendError] = useState<string | null>(null);

  const refreshMeta = useCallback(async () => {
    try {
      const [h, hist] = await Promise.all([api.health(), api.listHistory()]);
      setHealthInfo(h);
      setHistory(hist.campaigns);
      setBackendError(null);
    } catch (err) {
      setBackendError(err instanceof Error ? err.message : "Backend API unreachable on configured NEXT_PUBLIC_API_BASE_URL.");
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([api.health(), api.listHistory()])
      .then(([h, hist]) => {
        if (!active) return;
        setHealthInfo(h);
        setHistory(hist.campaigns);
        setBackendError(null);
      })
      .catch((err) => {
        if (active) setBackendError(err instanceof Error ? err.message : "Backend API unreachable on configured NEXT_PUBLIC_API_BASE_URL.");
      });
    return () => {
      active = false;
    };
  }, []);

  // If landing page passed ?prompt=..., automatically generate the plan once on arrival
  useEffect(() => {
    const passedPrompt = searchParams.get("prompt");
    if (passedPrompt && !activePlan) {
      api
        .generatePlan({ prompt: passedPrompt })
        .then((plan) => {
          setActivePlan(plan);
          refreshMeta();
        })
        .catch((err) => {
          setBackendError(err instanceof Error ? err.message : "Failed to auto-generate campaign plan.");
        });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleQuickSample = async () => {
    setPromptText(DEFAULT_PROMPT);
    setActiveTab("workspace");
    try {
      const plan = await api.generatePlan({ prompt: DEFAULT_PROMPT });
      setActivePlan(plan);
      setLastDiff(null);
      setBackendError(null);
      notify({
        tone: "success",
        title: "Sample Campaign Generated",
        description: `${plan.campaign_id} allocated ${formatINR(plan.total_allocated_inr)} across ${plan.selected_creators.length} creators.`,
      });
      await refreshMeta();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to generate demo campaign plan.";
      setBackendError(msg);
      notify({ tone: "error", title: "Generation Failed", description: msg });
    }
  };

  const handleRecalculate = async (payload: {
    new_budget_inr: number;
    objective_type?: ObjectiveType;
    max_creator_share_pct: number;
    risk_tolerance: "strict" | "moderate" | "permissive";
    excluded_creator_ids: string[];
    deliverable_overrides: Record<string, number>;
    reset_exclusions?: boolean;
    manager_instruction?: string;
  }) => {
    if (!activePlan) return;
    const res = await api.recalculatePlan({
      campaign_id: activePlan.campaign_id,
      base_plan: activePlan,
      ...payload,
    });
    setActivePlan(res.updated_plan);
    setLastDiff(res.diff);
    notify({
      tone: "success",
      title: `Allocation Updated (v${res.updated_plan.revision_number})`,
      description: `${formatINR(res.updated_plan.total_allocated_inr)} allocated across ${res.updated_plan.selected_creators.length} creators.`,
    });
    await refreshMeta();
  };

  const handleExcludeFromRecommendations = async (creatorId: string, mode: "exclude" | "replace" = "exclude") => {
    if (!activePlan) return;
    const priorExcluded = activePlan.applied_excluded_creator_ids || [];
    const mergedExcluded = Array.from(new Set([...priorExcluded, creatorId]));
    const res = await api.recalculatePlan({
      campaign_id: activePlan.campaign_id,
      base_plan: activePlan,
      new_budget_inr: activePlan.total_budget_inr,
      objective_type: activePlan.constraints.objective_type,
      max_creator_share_pct: activePlan.applied_max_creator_share_pct ?? 35,
      risk_tolerance: activePlan.applied_risk_tolerance ?? "moderate",
      excluded_creator_ids: mergedExcluded,
      manager_instruction:
        mode === "replace"
          ? `Replace ${creatorId} with optimal available alternative`
          : `Exclude ${creatorId} from campaign roster`,
    });
    setActivePlan(res.updated_plan);
    setLastDiff(res.diff);
    notify({
      tone: "info",
      title: mode === "replace" ? `Replaced ${creatorId}` : `Excluded ${creatorId}`,
      description: `Re-optimized portfolio in v${res.updated_plan.revision_number}.`,
    });
    await refreshMeta();
  };

  const handlePinFromRecommendations = async (creatorId: string) => {
    if (!activePlan) return;
    const priorExcluded = (activePlan.applied_excluded_creator_ids || []).filter((id) => id !== creatorId);
    const res = await api.recalculatePlan({
      campaign_id: activePlan.campaign_id,
      base_plan: activePlan,
      new_budget_inr: activePlan.total_budget_inr,
      objective_type: activePlan.constraints.objective_type,
      max_creator_share_pct: activePlan.applied_max_creator_share_pct ?? 35,
      risk_tolerance: activePlan.applied_risk_tolerance ?? "moderate",
      pinned_creator_ids: [creatorId],
      excluded_creator_ids: priorExcluded,
      manager_instruction: `Manually reconsider and pin ${creatorId} into portfolio`,
    });
    setActivePlan(res.updated_plan);
    setLastDiff(res.diff);
    notify({
      tone: "success",
      title: `Reconsidered & Pinned ${creatorId}`,
      description: `Portfolio recalculated to v${res.updated_plan.revision_number}.`,
    });
    await refreshMeta();
  };

  const handleNLRevise = async (instruction: string) => {
    if (!activePlan) {
      throw new Error("Generate a campaign plan before submitting revision instructions.");
    }
    const resp = await api.reviseCampaignNL({
      campaign_id: activePlan.campaign_id,
      base_plan: activePlan,
      instruction,
    });
    if (resp.action_type === "recalculate" && resp.recalculate_result) {
      setActivePlan(resp.recalculate_result.updated_plan);
      setLastDiff(resp.recalculate_result.diff);
      notify({
        tone: "success",
        title: `Plan Updated (v${resp.recalculate_result.updated_plan.revision_number})`,
        description: resp.interpretation_summary,
      });
      await refreshMeta();
    }
    return resp;
  };

  const handleInspectCreator = (creatorId: string) => {
    setSelectedCreatorId(creatorId);
    setActiveTab("creators");
  };

  const handleLoadCampaign = async (campaignId: string) => {
    const detail = await api.getCampaignDetail(campaignId);
    setActivePlan(detail.plan);
    setPromptText(detail.objective_text || detail.plan.constraints.campaign_title);
    setLastDiff(null);
    setActiveTab("workspace");
    notify({
      tone: "info",
      title: `Loaded ${campaignId}`,
      description: `Version v${detail.plan.revision_number} opened in Campaign Workspace.`,
    });
  };

  const handleRevisionRestored = (restoredPlan: CampaignPlan, diff: PlanDiffSummary) => {
    setActivePlan(restoredPlan);
    setLastDiff(diff);
    notify({
      tone: "success",
      title: `Restored Snapshot -> v${restoredPlan.revision_number}`,
      description: `Portfolio restored as non-destructive revision.`,
    });
    refreshMeta();
  };

  const handleDeleteCampaign = async (campaignId: string) => {
    await api.deleteCampaign(campaignId);
    if (activePlan?.campaign_id === campaignId) {
      setActivePlan(null);
      setLastDiff(null);
    }
    notify({ tone: "info", title: `Deleted ${campaignId}` });
    await refreshMeta();
  };

  const currentModuleLabel = WORKSPACE_MODULES.find((m) => m.id === activeTab)?.label || "Workspace";

  return (
    <div className="workspace-shell min-h-dvh flex text-slate-900">
      <SidebarNav
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        mobileOpen={mobileOpen}
        onToggleMobile={setMobileOpen}
        hasActivePlan={Boolean(activePlan)}
      />

      <div className="flex-1 flex flex-col min-w-0">
        {/* Enterprise Top Header Bar */}
        <header className="workspace-topbar sticky top-0 z-20 border-b border-slate-200 bg-white px-4 sm:px-8">
          <div className="flex h-16 items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                aria-label="Open sidebar navigation"
                className="lg:hidden inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                <Menu className="h-4 w-4" aria-hidden="true" />
              </button>
              <div className="flex items-center gap-2 text-sm min-w-0">
                <span className="hidden sm:inline text-slate-400 font-medium">Workspace</span>
                <span className="hidden sm:inline text-slate-300">/</span>
                <h1 className="truncate font-semibold text-slate-900 tracking-tight">{currentModuleLabel}</h1>
              </div>

              {activePlan && (
                <span className="hidden md:inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-xs font-mono font-medium text-indigo-700 tabular-nums">
                  <span className="h-1.5 w-1.5 rounded-full bg-indigo-600" />
                  {activePlan.campaign_id} · v{activePlan.revision_number} ·{" "}
                  {formatINR(activePlan.total_allocated_inr)} / {formatINR(activePlan.total_budget_inr)}
                </span>
              )}
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              {healthInfo && (
                <span className="hidden lg:inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-mono text-slate-600">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  {healthInfo.database_backend} · {healthInfo.primary_ml_model}
                </span>
              )}
              <Link
                href="/"
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors"
              >
                <span>Overview</span>
                <ArrowUpRight className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </header>

        <main id="main-content" className="workspace-main flex-1 p-4 sm:p-6 lg:p-9 max-w-[1600px] w-full mx-auto min-w-0">
          {backendError && (
            <div className="mb-6">
              <ErrorAlert
                title="Backend API Connection Issue"
                message={`${backendError} Ensure the FastAPI server is running.`}
                onRetry={refreshMeta}
              />
            </div>
          )}

          <div key={activeTab} className={`view-enter module-${activeTab}`}>
            {activeTab === "dashboard" && (
              <DashboardView
                activePlan={activePlan}
                healthInfo={healthInfo}
                history={history}
                onNavigate={setActiveTab}
                onQuickGenerateSample={handleQuickSample}
              />
            )}

            {activeTab === "workspace" && (
              <CommandCenterView
                promptText={promptText}
                onChangePrompt={setPromptText}
                activePlan={activePlan}
                lastDiff={lastDiff}
                onPlanGenerated={(plan) => {
                  setActivePlan(plan);
                  setLastDiff(null);
                  notify({
                    tone: "success",
                    title: `Campaign Plan Ready (${plan.campaign_id})`,
                    description: `${plan.selected_creators.length} creators selected using ${formatINR(plan.total_allocated_inr)}.`,
                  });
                  refreshMeta();
                }}
                onPlanApproved={(plan) => {
                  setActivePlan(plan);
                  notify({
                    tone: "success",
                    title: `Campaign ${plan.campaign_id} Approved`,
                    description: `Status locked as APPROVED for ${formatINR(plan.total_allocated_inr)}.`,
                  });
                  refreshMeta();
                }}
                onNavigate={setActiveTab}
                onRunAnalyze={api.analyzeCampaign}
                onRunGenerate={api.generatePlan}
                onRunNLRevise={handleNLRevise}
                onApproveCampaign={async (id, by, note) => {
                  const res = await api.approveCampaign(id, by, note);
                  return res.plan;
                }}
              />
            )}

            {activeTab === "recommendations" && (
              <RecommendationsView
                activePlan={activePlan}
                onInspectCreator={handleInspectCreator}
                onExcludeAndRecalculate={handleExcludeFromRecommendations}
                onPinAndRecalculate={handlePinFromRecommendations}
                onNavigate={setActiveTab}
              />
            )}

            {activeTab === "creators" && (
              <CreatorIntelView selectedCreatorId={selectedCreatorId} onSelectCreator={setSelectedCreatorId} />
            )}

            {activeTab === "trends" && (
              <TrendIntelView campaignNiches={activePlan?.constraints.relevant_niches || ["Skincare & Beauty", "College & Youth Lifestyle"]} />
            )}

            {activeTab === "audit" && <CampaignAuditView onInspectCreator={handleInspectCreator} />}

            {activeTab === "optimizer" && (
              <BudgetOptimizerView
                key={`${activePlan?.campaign_id || "none"}-v${activePlan?.revision_number || 0}`}
                activePlan={activePlan}
                lastDiff={lastDiff}
                onRecalculate={handleRecalculate}
                onNavigate={setActiveTab}
              />
            )}

            {activeTab === "evaluation" && <ModelEvalView />}

            {activeTab === "reports" && <ReportsExportsView activePlan={activePlan} onNavigate={setActiveTab} />}

            {activeTab === "history" && (
              <CampaignHistoryView
                history={history}
                activeCampaignId={activePlan?.campaign_id || null}
                onRefresh={refreshMeta}
                onLoadCampaign={handleLoadCampaign}
                onRevisionRestored={handleRevisionRestored}
                onCampaignDeleted={handleDeleteCampaign}
              />
            )}

            {activeTab === "settings" && <SettingsView />}
          </div>
        </main>
      </div>
    </div>
  );
}

export default function WorkspacePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-dvh flex flex-col items-center justify-center gap-3 bg-canvas text-sm text-muted" role="status">
          <div className="flex items-center gap-2">
            <BrandMark className="h-10 w-10" />
            <BrandWordmark />
          </div>
          <span>Loading workspace...</span>
        </div>
      }
    >
      <WorkspaceShell />
    </Suspense>
  );
}
