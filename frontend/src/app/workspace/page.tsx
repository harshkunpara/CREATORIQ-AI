"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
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
        .catch(() => {
          // Handled via command center if failed
        });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleQuickSample = async () => {
    setPromptText(DEFAULT_PROMPT);
    setActiveTab("workspace");
    const plan = await api.generatePlan({ prompt: DEFAULT_PROMPT });
    setActivePlan(plan);
    setLastDiff(null);
    await refreshMeta();
  };

  const handleRecalculate = async (payload: {
    new_budget_inr: number;
    objective_type?: ObjectiveType;
    max_creator_share_pct: number;
    risk_tolerance: "strict" | "moderate" | "permissive";
    excluded_creator_ids: string[];
    deliverable_overrides: Record<string, number>;
  }) => {
    if (!activePlan) return;
    const res = await api.recalculatePlan({
      campaign_id: activePlan.campaign_id,
      base_plan: activePlan,
      ...payload,
    });
    setActivePlan(res.updated_plan);
    setLastDiff(res.diff);
    await refreshMeta();
  };

  const handleExcludeFromRecommendations = async (creatorId: string) => {
    if (!activePlan) return;
    const res = await api.recalculatePlan({
      campaign_id: activePlan.campaign_id,
      base_plan: activePlan,
      new_budget_inr: activePlan.total_budget_inr,
      max_creator_share_pct: 35,
      risk_tolerance: "moderate",
      excluded_creator_ids: [creatorId],
    });
    setActivePlan(res.updated_plan);
    setLastDiff(res.diff);
    await refreshMeta();
  };

  const handleInspectCreator = (creatorId: string) => {
    setSelectedCreatorId(creatorId);
    setActiveTab("creators");
  };

  const handleLoadCampaign = async (campaignId: string) => {
    const detail = await api.getCampaignDetail(campaignId);
    setActivePlan(detail.plan);
    setPromptText(detail.plan.constraints.campaign_title);
    setLastDiff(null);
    setActiveTab("workspace");
  };

  return (
    <div className="min-h-dvh flex bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <SidebarNav
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        mobileOpen={mobileOpen}
        onToggleMobile={setMobileOpen}
        hasActivePlan={Boolean(activePlan)}
      />

      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Utility Bar */}
        <header className="sticky top-0 z-20 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]/90 backdrop-blur-md px-4 py-3 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 text-xs">
              <span className="font-bold uppercase tracking-wider text-muted">
                {WORKSPACE_MODULES.find((m) => m.id === activeTab)?.label}
              </span>
              {activePlan && (
                <span className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-blue-500/35 bg-blue-500/10 px-3 py-1 font-mono font-semibold text-blue-600 dark:text-blue-300">
                  {activePlan.campaign_id} · {formatINR(activePlan.total_allocated_inr)} / {formatINR(activePlan.total_budget_inr)}
                </span>
              )}
            </div>
            <div className="flex items-center gap-2.5">
              {healthInfo && (
                <span className="hidden md:inline-block rounded-lg bg-[var(--bg-elevated)] px-2.5 py-1 text-[11px] font-mono text-muted">
                  DB: {healthInfo.database_backend} · {healthInfo.primary_ml_model}
                </span>
              )}
              <ThemeToggle compact />
            </div>
          </div>
        </header>

        <main id="main-content" className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {backendError && (
            <div role="alert" className="mb-6 surface-card border-rose-500/40 bg-rose-500/10 p-4 text-xs font-semibold text-rose-600 dark:text-rose-300">
              Backend connection notice: {backendError} — ensure the FastAPI backend is running.
            </div>
          )}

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
              onPlanGenerated={(plan) => {
                setActivePlan(plan);
                setLastDiff(null);
                refreshMeta();
              }}
              onPlanApproved={(plan) => {
                setActivePlan(plan);
                refreshMeta();
              }}
              onNavigate={setActiveTab}
              onRunAnalyze={api.analyzeCampaign}
              onRunGenerate={api.generatePlan}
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
              activePlan={activePlan}
              lastDiff={lastDiff}
              onRecalculate={handleRecalculate}
              onNavigate={setActiveTab}
            />
          )}

          {activeTab === "evaluation" && <ModelEvalView />}

          {activeTab === "reports" && <ReportsExportsView activePlan={activePlan} onNavigate={setActiveTab} />}

          {activeTab === "history" && (
            <CampaignHistoryView history={history} onRefresh={refreshMeta} onLoadCampaign={handleLoadCampaign} />
          )}

          {activeTab === "settings" && <SettingsView />}
        </main>
      </div>
    </div>
  );
}

export default function WorkspacePage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-sm text-muted">Loading CREATORIQ AI Workspace...</div>}>
      <WorkspaceShell />
    </Suspense>
  );
}
