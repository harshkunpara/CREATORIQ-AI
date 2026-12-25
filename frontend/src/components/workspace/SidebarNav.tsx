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
  UserCheck,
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

const NAV_GROUPS: Array<{ title: string; ids: WorkspaceTabId[] }> = [
  { title: "Overview", ids: ["dashboard"] },
  { title: "Campaign Copilot", ids: ["workspace", "recommendations", "optimizer"] },
  { title: "Intelligence Agents", ids: ["creators", "trends", "audit"] },
  { title: "Validation & Governance", ids: ["evaluation", "reports", "history"] },
  { title: "System", ids: ["settings"] },
];

interface SidebarNavProps {
  activeTab: WorkspaceTabId;
  onSelectTab: (tab: WorkspaceTabId) => void;
  mobileOpen: boolean;
  onToggleMobile: (open: boolean) => void;
  hasActivePlan: boolean;
}

export function SidebarNav({ activeTab, onSelectTab, mobileOpen, onToggleMobile, hasActivePlan }: SidebarNavProps) {
  const modById = Object.fromEntries(WORKSPACE_MODULES.map((m) => [m.id, m])) as Record<
    WorkspaceTabId,
    (typeof WORKSPACE_MODULES)[number]
  >;

  const navContent = (
    <div className="flex h-full flex-col justify-between bg-white px-3.5 py-4">
      <div className="space-y-5">
        {/* Brand Lockup */}
        <div className="flex items-center justify-between px-1.5">
          <Link href="/" className="flex items-center gap-2.5 group">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white shadow-xs group-hover:bg-indigo-700 transition-colors">
              <BrainCircuit className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
            <div>
              <span className="block text-sm font-bold tracking-tight text-slate-900">
                CREATORIQ <span className="text-indigo-600">AI</span>
              </span>
              <span className="block text-[11px] font-medium text-slate-500">EnCode 2027 Workspace</span>
            </div>
          </Link>
          <button
            type="button"
            onClick={() => onToggleMobile(false)}
            aria-label="Close navigation menu"
            className="lg:hidden inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 hover:text-slate-800 cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Grouped Navigation */}
        <nav aria-label="Workspace modules" className="space-y-4">
          {NAV_GROUPS.map((group) => (
            <div key={group.title} className="space-y-1">
              <p className="px-2.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                {group.title}
              </p>
              <div className="space-y-0.5">
                {group.ids.map((id) => {
                  const mod = modById[id];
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
                      className={`group flex w-full min-h-9 items-center justify-between gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-[13px] transition-colors cursor-pointer ${
                        active
                          ? "bg-indigo-50/90 text-indigo-700 font-semibold"
                          : "text-slate-600 font-medium hover:bg-slate-50 hover:text-slate-900"
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <Icon
                          className={`h-4 w-4 shrink-0 transition-colors ${
                            active ? "text-indigo-600" : "text-slate-400 group-hover:text-slate-600"
                          }`}
                          aria-hidden="true"
                        />
                        <span className="truncate">{mod.label}</span>
                      </span>
                      {mod.id === "recommendations" && hasActivePlan && (
                        <span
                          className="h-2 w-2 shrink-0 rounded-full bg-emerald-500 ring-2 ring-emerald-100"
                          aria-label="Active plan ready"
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>
      </div>

      {/* Footer Inference Status + Workspace Identity */}
      <div className="space-y-2.5 pt-4 border-t border-slate-100">
        <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 space-y-1">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700">
            <Activity className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
            <span>ML Inference Connected</span>
          </div>
          <p className="text-[11px] text-slate-500 leading-snug">
            XGBoost + CQR Intervals + HiGHS MILP Optimizer
          </p>
        </div>

        <div className="flex items-center gap-2.5 rounded-xl border border-slate-200/80 bg-white px-3 py-2">
          <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-indigo-700">
            <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold text-slate-800">Campaign Strategist</p>
            <p className="truncate text-[11px] text-slate-500">India Workspace (INR)</p>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Mobile Floating Drawer Trigger */}
      <button
        type="button"
        onClick={() => onToggleMobile(true)}
        aria-label="Open navigation menu"
        aria-expanded={mobileOpen}
        aria-controls="mobile-workspace-nav"
        className="lg:hidden fixed bottom-4 right-4 z-40 inline-flex h-12 w-12 items-center justify-center rounded-full bg-indigo-600 text-white shadow-lg hover:bg-indigo-700 transition-colors cursor-pointer"
      >
        <Menu className="h-5 w-5" aria-hidden="true" />
      </button>

      {/* Desktop Sticky Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 border-r border-slate-200 bg-white sticky top-0 h-dvh overflow-y-auto">
        {navContent}
      </aside>

      {/* Mobile Overlay Drawer */}
      {mobileOpen && (
        <div id="mobile-workspace-nav" role="dialog" aria-modal="true" aria-label="Workspace navigation" className="lg:hidden fixed inset-0 z-50 flex">
          <div className="fixed inset-0 bg-slate-900/35 backdrop-blur-xs" onClick={() => onToggleMobile(false)} />
          <aside className="relative z-10 w-72 max-w-[85vw] bg-white border-r border-slate-200 h-dvh overflow-y-auto shadow-2xl">
            {navContent}
          </aside>
        </div>
      )}
    </>
  );
}
