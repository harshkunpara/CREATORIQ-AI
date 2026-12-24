"use client";

import Link from "next/link";
import {
  Activity,
  Award,
  BarChart3,
  BrainCircuit,
  FileDown,
  History,
  LayoutDashboard,
  Menu,
  PieChart,
  Settings,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Users,
  X,
} from "lucide-react";

export type WorkspaceTabId =
  | "dashboard"
  | "workspace"
  | "recommendations"
  | "creators"
  | "trends"
  | "audit"
  | "optimizer"
  | "evaluation"
  | "reports"
  | "history"
  | "settings";

export const WORKSPACE_MODULES: Array<{ id: WorkspaceTabId; label: string; icon: typeof LayoutDashboard }> = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { id: "workspace", label: "Campaign Workspace", icon: Sparkles },
  { id: "recommendations", label: "AI Recommendations", icon: Award },
  { id: "creators", label: "Creator Intelligence", icon: Users },
  { id: "trends", label: "Trend Intelligence", icon: TrendingUp },
  { id: "audit", label: "Campaign Audit", icon: ShieldCheck },
  { id: "optimizer", label: "Budget Optimizer", icon: PieChart },
  { id: "evaluation", label: "Prediction Evaluation", icon: BarChart3 },
  { id: "reports", label: "Reports & Exports", icon: FileDown },
  { id: "history", label: "Campaign History", icon: History },
  { id: "settings", label: "Settings", icon: Settings },
];

interface SidebarNavProps {
  activeTab: WorkspaceTabId;
  onSelectTab: (tab: WorkspaceTabId) => void;
  mobileOpen: boolean;
  onToggleMobile: (open: boolean) => void;
  hasActivePlan: boolean;
}

export function SidebarNav({ activeTab, onSelectTab, mobileOpen, onToggleMobile, hasActivePlan }: SidebarNavProps) {
  const navContent = (
    <div className="flex h-full flex-col justify-between p-4">
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2.5 font-bold tracking-tight">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-violet-600 text-white">
              <BrainCircuit className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <span className="block text-sm font-extrabold">
                CREATORIQ <span className="text-blue-500">AI</span>
              </span>
              <span className="block text-[10px] font-medium text-muted">EnCode 2027 Platform</span>
            </div>
          </Link>
          <button
            type="button"
            onClick={() => onToggleMobile(false)}
            aria-label="Close navigation menu"
            className="lg:hidden inline-flex min-h-9 min-w-9 items-center justify-center rounded-lg border border-[var(--border-subtle)] cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <nav aria-label="Workspace modules" className="space-y-1">
          {WORKSPACE_MODULES.map((mod) => {
            const Icon = mod.icon;
            const active = activeTab === mod.id;
            return (
              <button
                key={mod.id}
                type="button"
                aria-current={active ? "page" : undefined}
                onClick={() => {
                  onSelectTab(mod.id);
                  onToggleMobile(false);
                }}
                className={`flex w-full min-h-10 items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-left text-sm font-medium transition-colors cursor-pointer ${
                  active
                    ? "bg-blue-600/15 text-blue-600 dark:text-blue-300 border border-blue-500/35"
                    : "text-muted hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] border border-transparent"
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{mod.label}</span>
                </span>
                {mod.id === "recommendations" && hasActivePlan && (
                  <span className="h-2 w-2 rounded-full bg-emerald-500" aria-label="Active plan ready" />
                )}
              </button>
            );
          })}
        </nav>
      </div>

      <div className="surface-elevated p-3 text-xs space-y-1.5">
        <div className="flex items-center gap-1.5 font-semibold text-emerald-600 dark:text-emerald-300">
          <Activity className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Real ML Inference Active</span>
        </div>
        <p className="text-[11px] text-muted leading-snug">
          Chronological Scikit-learn/XGBoost + CQR Intervals + HiGHS MILP Optimizer.
        </p>
      </div>
    </div>
  );

  return (
    <>
      {/* Mobile Drawer Toggle */}
      <button
        type="button"
        onClick={() => onToggleMobile(true)}
        aria-label="Open navigation menu"
        className="lg:hidden fixed bottom-4 right-4 z-40 inline-flex min-h-12 min-w-12 items-center justify-center rounded-full bg-blue-600 text-white shadow-lg cursor-pointer"
      >
        <Menu className="h-5 w-5" aria-hidden="true" />
      </button>

      {/* Desktop Sticky Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] sticky top-0 h-dvh overflow-y-auto">
        {navContent}
      </aside>

      {/* Mobile Overlay Drawer */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs" onClick={() => onToggleMobile(false)} />
          <aside className="relative z-10 w-72 max-w-[85vw] bg-[var(--bg-surface)] border-r border-[var(--border-subtle)] h-dvh overflow-y-auto">
            {navContent}
          </aside>
        </div>
      )}
    </>
  );
}
