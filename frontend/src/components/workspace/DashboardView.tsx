"use client";

import {
  ArrowRight,
  BrainCircuit,
  CheckCircle2,
  PieChart as PieChartIcon,
  ShieldCheck,
  Play,
  TrendingUp,
  Users,
} from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { CHART_COLORS, LIGHT_AXIS_TICK, LIGHT_TOOLTIP_STYLE } from "@/components/ui/ChartTheme";
import { Badge, Button, KpiCard, SectionHeader, SurfaceCard } from "@/components/ui/SurfaceCard";
import { formatCountCompact, formatINR, formatINRCompact } from "@/lib/formatters";
import type { CampaignHistorySummary, CampaignPlan } from "@/lib/types";
import type { WorkspaceTabId } from "./SidebarNav";

interface DashboardViewProps {
  activePlan: CampaignPlan | null;
  healthInfo: {
    total_creators_loaded: number;
    total_dedup_posts: number;
    primary_ml_model: string;
    database_backend: string;
  } | null;
  history: CampaignHistorySummary[];
  onNavigate: (tab: WorkspaceTabId) => void;
  onQuickGenerateSample: () => void;
}

export function DashboardView({ activePlan, healthInfo, history, onNavigate, onQuickGenerateSample }: DashboardViewProps) {
  const portfolioChartData =
    activePlan?.selected_creators.map((c) => ({
      id: c.creator_id,
      allocated: c.allocated_inr,
      engagements: c.predicted_engagements_median,
    })) || [];

  return (
    <div className="space-y-6">
      <SectionHeader
        eyebrow="Executive Overview"
        title="Intelligence Dashboard"
        description="Live multi-agent campaign status, chronological ML catalog coverage, and constrained INR budget utilization."
        action={
          <div className="flex flex-wrap gap-2.5">
            <Button variant="primary" size="md" onClick={onQuickGenerateSample}>
              <Play className="h-4 w-4" aria-hidden="true" />
              <span>Run Sunscreen ₹10L Demo Plan</span>
            </Button>
            <Button variant="secondary" size="md" onClick={() => onNavigate("workspace")}>
              <span>Open Command Center</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        }
      />

      {/* Top KPI Grid */}
      <div className="dashboard-metrics grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Indexed Historical Posts"
          value={healthInfo ? healthInfo.total_dedup_posts.toLocaleString("en-IN") : "27,823"}
          sublabel={`Across ${healthInfo ? healthInfo.total_creators_loaded.toLocaleString("en-IN") : "5,073"} anonymized creators`}
          icon={<Users className="h-4 w-4" />}
          tone="indigo"
        />

        <KpiCard
          label="Active ML Predictor"
          value={<span className="text-lg">{healthInfo ? healthInfo.primary_ml_model : "Loading..."}</span>}
          sublabel="Chronological split + 80%/90% CQR intervals"
          icon={<BrainCircuit className="h-4 w-4" />}
          tone="violet"
        />

        <KpiCard
          label="Active Campaign Allocation"
          value={activePlan ? formatINR(activePlan.total_allocated_inr) : "No active plan"}
          sublabel={
            activePlan
              ? `${activePlan.budget_utilization_pct}% of ${formatINR(activePlan.total_budget_inr)} utilized (${activePlan.selected_creators.length} creators)`
              : "Launch a brief in Campaign Workspace"
          }
          icon={<PieChartIcon className="h-4 w-4" />}
          tone="emerald"
        />

        <KpiCard
          label="Expected Authentic Lift"
          value={
            <span className={activePlan ? "text-emerald-600" : "text-slate-400"}>
              {activePlan ? `+${activePlan.authentic_engagement_lift_vs_most_followed_pct}%` : "—"}
            </span>
          }
          sublabel={
            activePlan
              ? `${formatCountCompact(activePlan.expected_engagements_median)} est. engagements vs Most-Followed`
              : "Compare vs Most-Followed after plan run"
          }
          icon={<TrendingUp className="h-4 w-4" />}
          tone="indigo"
        />
      </div>

      {/* Active Plan Snapshot & Analytics Chart or Clean Empty State */}
      {activePlan ? (
        <div className="space-y-5">
          <SurfaceCard className="space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
              <div className="space-y-1.5 max-w-3xl">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h2 className="text-lg font-semibold text-slate-900">{activePlan.constraints.campaign_title}</h2>
                  <Badge tone="emerald">
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {activePlan.status.toUpperCase()} · v{activePlan.revision_number}
                    </span>
                  </Badge>
                </div>
                <p className="text-sm text-slate-600 leading-relaxed">{activePlan.executive_summary}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button variant="primary" size="sm" onClick={() => onNavigate("recommendations")}>
                  Inspect Creators ({activePlan.selected_creators.length})
                </Button>
                <Button variant="secondary" size="sm" onClick={() => onNavigate("optimizer")}>
                  Adjust Budget (₹10L → ₹6L)
                </Button>
              </div>
            </div>

            <div className="grid gap-6 lg:grid-cols-12 items-start">
              {/* Real Portfolio Allocation Visual */}
              <div className="lg:col-span-7 space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Active Allocation by Selected Creator (INR)
                  </h3>
                  <span className="text-xs text-slate-500 font-mono tabular-nums">
                    {activePlan.selected_creators.length} selected
                  </span>
                </div>
                <div className="h-56 w-full rounded-xl border border-slate-200/80 bg-slate-50/50 p-3">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={portfolioChartData} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke={CHART_COLORS.grid} vertical={false} />
                      <XAxis dataKey="id" tick={LIGHT_AXIS_TICK} axisLine={{ stroke: CHART_COLORS.grid }} tickLine={false} />
                      <YAxis
                        tickFormatter={(v) => formatINRCompact(Number(v))}
                        tick={LIGHT_AXIS_TICK}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        contentStyle={LIGHT_TOOLTIP_STYLE}
                        formatter={(value, name) =>
                          name === "allocated"
                            ? [formatINR(Number(value ?? 0)), "Allocated INR"]
                            : [formatCountCompact(Number(value ?? 0)), "Median Engagements"]
                        }
                      />
                      <Bar dataKey="allocated" name="allocated" fill={CHART_COLORS.indigo} radius={[6, 6, 0, 0]} maxBarSize={44} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Three Specialist Agent Execution Traces */}
              <div className="lg:col-span-5 space-y-2.5">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Multi-Agent Execution Traces
                </h3>
                <div className="space-y-2.5">
                  {activePlan.agent_traces.map((trace) => (
                    <div key={trace.agent_name} className="surface-elevated p-3.5 space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-900">{trace.agent_name}</span>
                        <span className="rounded bg-white px-1.5 py-0.5 border border-slate-200 text-[11px] font-mono text-slate-500 tabular-nums">
                          {trace.duration_ms}ms
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 leading-relaxed">{trace.summary}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </SurfaceCard>
        </div>
      ) : (
        <section className="dashboard-start">
          <div className="dashboard-start-copy">
            <span className="start-icon"><ShieldCheck className="h-5 w-5" aria-hidden="true" /></span>
            <p className="start-label">Campaign workspace</p>
            <h2>Ready to plan your next creator campaign</h2>
            <p>Enter a natural-language objective in the AI Campaign Command Center or run the preset Sunscreen ₹10L campaign to orchestrate all three specialist agents and the MILP budget optimizer.</p>
            <div className="flex flex-wrap gap-2.5 pt-2">
              <Button variant="primary" onClick={onQuickGenerateSample}>
                <Play className="h-4 w-4" aria-hidden="true" />
                Run Sunscreen ₹10L Demo Plan
              </Button>
              <Button variant="secondary" onClick={() => onNavigate("workspace")}>Write Custom Brief</Button>
            </div>
          </div>
          <div className="dashboard-start-modules">
            <p className="start-label">Intelligence modules</p>
            {([
              { label: "Trend Intelligence", tab: "trends", icon: TrendingUp },
              { label: "Creator Intelligence", tab: "creators", icon: Users },
              { label: "Campaign Audit", tab: "audit", icon: ShieldCheck },
            ] as const).map(({ label, tab, icon: Icon }) => (
              <button key={tab} type="button" onClick={() => onNavigate(tab)} className="start-module">
                <Icon className="h-4 w-4" aria-hidden="true" />
                <span>{label}</span>
                <ArrowRight className="ml-auto h-4 w-4" aria-hidden="true" />
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Recent Saved History */}
      <SurfaceCard className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Saved Campaigns ({history.length})</h2>
            <p className="text-xs text-slate-500">Persisted campaign versions and allocation snapshots</p>
          </div>
          <Button variant="ghost" size="sm" onClick={() => onNavigate("history")}>
            <span>View All History</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
        </div>
        {history.length === 0 ? (
          <p className="text-sm text-slate-500 py-2">
            No saved campaigns yet. Generate a plan to persist it automatically.
          </p>
        ) : (
          <div className="grid gap-3 md:grid-cols-3">
            {history.slice(0, 3).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate("history")}
                className="text-left rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-1.5 hover:border-indigo-300 hover:bg-white transition-colors cursor-pointer"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono text-slate-500">{item.id}</span>
                  <Badge tone={item.status === "approved" ? "emerald" : "indigo"}>{item.status.toUpperCase()}</Badge>
                </div>
                <p className="font-semibold text-sm text-slate-900 truncate">{item.title}</p>
                <p className="text-xs text-slate-600 tabular-nums">
                  {formatINR(item.allocated_inr)} / {formatINR(item.budget_inr)} · {item.selected_creator_count} creators
                </p>
              </button>
            ))}
          </div>
        )}
      </SurfaceCard>
    </div>
  );
}
