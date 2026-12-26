"use client";

import Link from "next/link";
import { useState } from "react";
import { BrandMark, BrandWordmark } from "@/components/ui/BrandMark";
import {
  ListChecks,
  BarChart3,
  FileDown,
  History,
  LayoutDashboard,
  PieChart,
  Settings,
  ShieldCheck,
  PanelsTopLeft,
  PanelLeftClose,
  PanelLeftOpen,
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
  { id: "workspace", label: "Campaign Workspace", icon: PanelsTopLeft },
  { id: "recommendations", label: "Creator Recommendations", icon: ListChecks },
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
  { title: "Workspace", ids: ["dashboard", "workspace", "recommendations", "optimizer"] },
  { title: "Intelligence", ids: ["creators", "trends", "audit"] },
  { title: "Reporting", ids: ["evaluation", "reports", "history"] },
  { title: "Preferences", ids: ["settings"] },
];

interface SidebarNavProps {
  activeTab: WorkspaceTabId;
  onSelectTab: (tab: WorkspaceTabId) => void;
  mobileOpen: boolean;
  onToggleMobile: (open: boolean) => void;
  hasActivePlan: boolean;
}

export function SidebarNav({ activeTab, onSelectTab, mobileOpen, onToggleMobile, hasActivePlan }: SidebarNavProps) {
  const [collapsed, setCollapsed] = useState(false);
  const modById = Object.fromEntries(WORKSPACE_MODULES.map((m) => [m.id, m])) as Record<
    WorkspaceTabId,
    (typeof WORKSPACE_MODULES)[number]
  >;

  const navContent = (
    <div className="workspace-nav-content">
      <div className="workspace-brand">
        <Link href="/" className="brand-lockup" aria-label="CreatorIQ AI home">
          <BrandMark className="h-10 w-10 shrink-0" />
          <span className="brand-details">
            <BrandWordmark />
            <span className="brand-caption">Campaign intelligence</span>
          </span>
        </Link>
        <button
          type="button"
          className="sidebar-collapse"
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          aria-expanded={!collapsed}
          onClick={() => setCollapsed((value) => !value)}
        >
          {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
        </button>
        <button type="button" onClick={() => onToggleMobile(false)} aria-label="Close navigation menu" className="nav-close lg:hidden">
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
      <nav aria-label="Workspace modules" className="workspace-nav">
        {NAV_GROUPS.map((group) => (
          <div key={group.title} className="nav-group">
            <p className="nav-group-title">{group.title}</p>
            {group.ids.map((id) => {
              const mod = modById[id];
              const Icon = mod.icon;
              const active = activeTab === mod.id;
              return (
                <button key={mod.id} type="button" aria-label={mod.label} title={collapsed && !mobileOpen ? mod.label : undefined} aria-current={active ? "page" : undefined}
                  onClick={() => { onSelectTab(mod.id); onToggleMobile(false); }}
                  className={`nav-item ${active ? "is-active" : ""}`}>
                  <Icon className="nav-icon" aria-hidden="true" />
                  <span className="nav-label min-w-0">{mod.label}</span>
                  {mod.id === "recommendations" && hasActivePlan && <span className="nav-ready" aria-label="Active plan ready" />}
                </button>
              );
            })}
          </div>
        ))}
      </nav>
      <div className="workspace-identity">
        <span className="identity-avatar"><UserCheck className="h-4 w-4" aria-hidden="true" /></span>
        <div className="min-w-0">
          <p className="identity-name">Campaign Strategist</p>
          <p className="identity-caption">India Workspace · INR</p>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside className={`workspace-sidebar hidden lg:block ${collapsed ? "is-collapsed" : ""}`}>{navContent}</aside>
      {mobileOpen && (
        <div id="mobile-workspace-nav" role="dialog" aria-modal="true" aria-label="Workspace navigation" className="lg:hidden fixed inset-0 z-50 flex">
          <div className="fixed inset-0 bg-slate-950/35" onClick={() => onToggleMobile(false)} />
          <aside className="workspace-sidebar mobile-sidebar">{navContent}</aside>
        </div>
      )}
    </>
  );
}
