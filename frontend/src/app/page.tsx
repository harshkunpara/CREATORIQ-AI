"use client";

import Link from "next/link";
import { BrandMark, BrandWordmark } from "@/components/ui/BrandMark";
import { useEffect, useState } from "react";
import {
  ArrowRight,
  ChevronRight,
  ClipboardList,
  LayoutGrid,
  Users,
  BarChart3,
  CheckCircle2,
  Cpu,
  Layers,
  LineChart,
  Lock,
  PieChart,
  ShieldCheck,
  TrendingUp,
} from "lucide-react";
import { api } from "@/lib/api";

const DEFAULT_SAMPLE_PROMPT =
  "We are launching a sunscreen brand for college students. Our target audience is 18–25 years old. We have a marketing budget of ₹10,00,000 and want maximum authentic engagement.";

export default function LandingPage() {
  const [liveStats, setLiveStats] = useState<{
    posts: number;
    creators: number;
    modelName: string;
    coverage80: number | null;
    liftPct: number | null;
  }>({
    posts: 27823,
    creators: 5073,
    modelName: "Chronological ML Ensemble",
    coverage80: null,
    liftPct: null,
  });

  useEffect(() => {
    let active = true;
    Promise.allSettled([api.health(), api.getModelEvaluation()]).then(([hRes, eRes]) => {
      if (!active) return;
      const next = { ...liveStats };
      if (hRes.status === "fulfilled") {
        next.posts = hRes.value.total_dedup_posts;
        next.creators = hRes.value.total_creators_loaded;
        next.modelName = hRes.value.primary_ml_model;
      }
      if (eRes.status === "fulfilled") {
        const ev = eRes.value.evaluation as Record<string, Record<string, unknown>>;
        const c3 = ev?.check_3_interval_calibration?.overall as Record<string, number> | undefined;
        const c4 = ev?.check_4_budget_selection_benchmark?.budget_10_lakh as Record<string, number> | undefined;
        if (c3?.empirical_coverage_80_pct) next.coverage80 = c3.empirical_coverage_80_pct;
        if (c4?.authentic_engagement_lift_pct) next.liftPct = c4.authentic_engagement_lift_pct;
      }
      setLiveStats(next);
    });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const launchUrl = `/workspace?prompt=${encodeURIComponent(DEFAULT_SAMPLE_PROMPT)}`;

  return (
    <div className="landing-shell min-h-dvh flex flex-col text-slate-900">
      {/* Enterprise Navigation Bar */}
      <header className="landing-header sticky top-0 z-30 border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5 font-semibold tracking-tight text-slate-900">
            <BrandMark className="h-9 w-9 shrink-0" />
            <BrandWordmark />
          </Link>

          <nav aria-label="Primary" className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
            <a href="#workflow" className="hover:text-slate-900 transition-colors">
              How It Works
            </a>
            <a href="#agents" className="hover:text-slate-900 transition-colors">
              Specialist Agents
            </a>
            <a href="#forecasting" className="hover:text-slate-900 transition-colors">
              ML &amp; Optimizer
            </a>
            <a href="#explainability" className="hover:text-slate-900 transition-colors">
              Explainability
            </a>
          </nav>

          <div className="flex items-center gap-3">
            <Link
              href="/workspace?tab=evaluation"
              className="hidden sm:inline-flex min-h-9 items-center rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 hover:border-slate-300 transition-colors"
            >
              Model Benchmarks
            </Link>
            <Link
              href="/workspace"
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white shadow-xs hover:bg-indigo-700 transition-colors"
            >
              <span>Launch Workspace</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </header>

      <main id="main-content" className="flex-1">
        {/* Hero */}
        <section className="relative overflow-hidden border-b border-slate-200 bg-white py-16 sm:py-24">
          <div
            aria-hidden="true"
            className="hero-rule"
          />
          <div className="relative mx-auto grid max-w-7xl gap-12 px-4 sm:px-6 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-6 space-y-6">
              <div className="hero-kicker">
                <span className="kicker-line" aria-hidden="true" />
                Creator campaign intelligence
              </div>
              <h1 className="hero-title">
                Creator campaign planning, with confidence.
              </h1>

              <p className="max-w-xl text-base sm:text-lg text-slate-600 leading-relaxed">
                Enterprise influencer campaign intelligence and constrained budget optimization. Translate natural
                language briefs into calibrated ML performance forecasts, authenticity risk audits, and a mathematically
                optimal INR creator portfolio.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link
                  href={launchUrl}
                  className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 transition-colors"
                >
                  <span>Run Sample Sunscreen Brief (₹10L)</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <Link
                  href="/workspace?tab=evaluation"
                  className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-medium text-slate-700 shadow-2xs hover:bg-slate-50 hover:border-slate-300 transition-colors"
                >
                  <BarChart3 className="h-4 w-4 text-indigo-600" aria-hidden="true" />
                  <span>Inspect ML Validation</span>
                </Link>
              </div>

              <dl className="grid grid-cols-3 gap-6 pt-6 border-t border-slate-200">
                <div>
                  <dt className="text-xs font-medium text-slate-500">Public Posts Indexed</dt>
                  <dd className="mt-1 text-2xl font-semibold tracking-tight text-slate-900 font-mono tabular-nums">
                    {liveStats.posts.toLocaleString("en-IN")}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-slate-500">Anonymized Creators</dt>
                  <dd className="mt-1 text-2xl font-semibold tracking-tight text-slate-900 font-mono tabular-nums">
                    {liveStats.creators.toLocaleString("en-IN")}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-slate-500">80% Conformal Coverage</dt>
                  <dd className="mt-1 text-2xl font-semibold tracking-tight text-emerald-600 font-mono tabular-nums">
                    {liveStats.coverage80 !== null ? `${liveStats.coverage80.toFixed(1)}%` : "Calibrated"}
                  </dd>
                </div>
              </dl>
            </div>

            {/* Interactive SaaS Workspace Preview Frame */}
            <div className="lg:col-span-6">
              <div className="product-preview">
                <div className="preview-bar">
                  <div className="preview-brand"><BrandMark className="h-7 w-7" /> <BrandWordmark /></div>
                  <span className="preview-divider" />
                  <span className="preview-context">Workspace</span>
                  <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                  <span className="preview-current">Campaign brief</span>
                </div>
                <div className="preview-body">
                  <div className="preview-title-row">
                    <div>
                      <p className="preview-overline">Sample workspace</p>
                      <h2>Campaign brief</h2>
                    </div>
                    <span className="preview-icon"><ClipboardList className="h-5 w-5" /></span>
                  </div>
                  <div className="preview-brief">
                    <p className="preview-overline">Campaign objective</p>
                    <p>{DEFAULT_SAMPLE_PROMPT}</p>
                  </div>
                  <div className="preview-facts">
                    <div><span>Budget</span><strong>₹10,00,000</strong></div>
                    <div><span>Audience</span><strong>18–25 years</strong></div>
                    <div><span>Objective</span><strong>Authentic engagement</strong></div>
                  </div>
                  <div className="preview-section-title"><LayoutGrid className="h-4 w-4" /> Intelligence workflow</div>
                  <div className="preview-steps">
                    {[
                      { name: "Brief analysis", detail: "Campaign constraints", icon: ClipboardList },
                      { name: "Trend Scout", detail: "Niche forecasting", icon: TrendingUp },
                      { name: "Influencer Intel", detail: liveStats.modelName, icon: Users },
                      { name: "Campaign Auditor", detail: "Authenticity signals", icon: ShieldCheck },
                      { name: "Budget optimizer", detail: "Constrained allocation", icon: PieChart },
                    ].map(({ name, detail, icon: Icon }) => (
                      <div className="preview-step" key={name}>
                        <span className="preview-step-icon"><Icon className="h-4 w-4" /></span>
                        <strong>{name}</strong><span className="preview-step-detail">{detail}</span>
                      </div>
                    ))}
                  </div>
                  {liveStats.liftPct !== null && <p className="preview-benchmark">Benchmark engagement lift · {liveStats.liftPct}%</p>}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Workflow */}
        <section id="workflow" className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
          <div className="max-w-2xl mb-10 space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">Architecture Workflow</p>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
              How CREATORIQ AI Works
            </h2>
            <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
              Every recommendation flows through an inspectable multi-agent pipeline where trained ML models and
              mathematical optimization to guide each budget allocation.
            </p>
          </div>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                icon: Layers,
                title: "1. Natural-Language Brief",
                desc: "Enter product, age group, INR budget, and goal without tedious dropdown forms. Clarifies only when critical constraints are missing.",
              },
              {
                icon: Cpu,
                title: "2. Three-Agent Evaluation",
                desc: "Trend Scout, Influencer Intel, and Campaign Auditor evaluate creators independently and log conflicts transparently.",
              },
              {
                icon: PieChart,
                title: "3. Constrained Allocation",
                desc: "Mixed-Integer Linear Programming maximizes risk-adjusted authentic engagement while enforcing budget and anti-concentration caps.",
              },
              {
                icon: LineChart,
                title: "4. Live Budget Sensitivity",
                desc: "Drop budget from ₹10,00,000 to ₹6,00,000 or pin/exclude creators to see real portfolio recalculations and diffs.",
              },
            ].map((card) => {
              const Icon = card.icon;
              return (
                <div key={card.title} className="surface-card-interactive p-5 space-y-3">
                  <div className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-indigo-100 bg-indigo-50 text-indigo-600">
                    <Icon className="h-4.5 w-4.5" aria-hidden="true" />
                  </div>
                  <h3 className="text-sm font-semibold text-slate-900">{card.title}</h3>
                  <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">{card.desc}</p>
                </div>
              );
            })}
          </div>
        </section>

        {/* 3 Specialist Agents */}
        <section id="agents" className="border-y border-slate-200 bg-white py-16">
          <div className="mx-auto max-w-7xl px-4 sm:px-6">
            <div className="max-w-2xl mb-10 space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">Multi-Agent Core</p>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
                Three Specialist AI Agents
              </h2>
              <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                Independent signal generation with explicit conflict arbitration when high reach collides with anomalous
                engagement patterns.
              </p>
            </div>
            <div className="grid gap-6 lg:grid-cols-3">
              <article className="surface-card-interactive p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-indigo-100 bg-indigo-50 text-indigo-600">
                    <TrendingUp className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-mono font-medium text-slate-600">
                    Time-Series Agent
                  </span>
                </div>
                <h3 className="text-base font-semibold text-slate-900">Trend Scout Agent</h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Analyzes historical topic engagement trajectories, detects Emerging vs Declining categories, and runs
                  Holt damped linear forecasting anchored by Q2 2026 Indian creator benchmarks.
                </p>
                <ul className="space-y-1.5 pt-2 border-t border-slate-100 text-xs text-slate-600">
                  <li className="flex items-center gap-2">
                    <span className="h-1.5 w-1.5 rounded-full bg-indigo-500" />
                    Emerging &amp; declining niche classification
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="h-1.5 w-1.5 rounded-full bg-indigo-500" />
                    Evidence-tiered trend confidence (High / Moderate / Low)
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="h-1.5 w-1.5 rounded-full bg-indigo-500" />
                    Regional India language &amp; niche growth cues
                  </li>
                </ul>
              </article>

              <article className="surface-card-interactive p-6 space-y-4 border-indigo-200 ring-1 ring-indigo-100/80">
                <div className="flex items-center justify-between">
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-violet-100 bg-violet-50 text-violet-600">
                    <Layers className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span className="rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-[11px] font-mono font-medium text-indigo-700">
                    Chronological ML Core
                  </span>
                </div>
                <h3 className="text-base font-semibold text-slate-900">Influencer Intel Agent</h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Trained strictly on older posts to predict future post views and engagements with Random Forest,
                  HistGradientBoosting, and XGBoost plus Conformalized Quantile Regression intervals.
                </p>
                <ul className="space-y-1.5 pt-2 border-t border-slate-100 text-xs text-slate-600">
                  <li className="flex items-center gap-2">
                    <span className="h-1.5 w-1.5 rounded-full bg-violet-500" />
                    Causal prior-post EWMA, slope, cadence &amp; dispersion
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="h-1.5 w-1.5 rounded-full bg-violet-500" />
                    Benchmarked against Recent-Avg &amp; LLM baselines
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="h-1.5 w-1.5 rounded-full bg-violet-500" />
                    Local counterfactual feature attributions
                  </li>
                </ul>
              </article>

              <article className="surface-card-interactive p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-emerald-100 bg-emerald-50 text-emerald-600">
                    <ShieldCheck className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-mono font-medium text-slate-600">
                    Anomaly &amp; Suitability
                  </span>
                </div>
                <h3 className="text-base font-semibold text-slate-900">Campaign Auditor Agent</h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Runs Isolation Forest and peer-normalized engagement z-scores to flag erratic spikes, skewed
                  comment-to-like ratios, and insufficient creator post history.
                </p>
                <ul className="space-y-1.5 pt-2 border-t border-slate-100 text-xs text-slate-600">
                  <li className="flex items-center gap-2">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                    Non-accusatory risk signals (never claims fraud proof)
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                    Explicit insufficient-evidence flags (&lt;4 posts)
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                    Brand-niche suitability &amp; disabled-comment checks
                  </li>
                </ul>
              </article>
            </div>
          </div>
        </section>

        {/* ML & Budget Optimizer Preview */}
        <section id="forecasting" className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="surface-card p-6 space-y-5">
              <div className="space-y-1.5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-indigo-600">
                  Calibrated Uncertainty
                </p>
                <h2 className="text-xl font-semibold tracking-tight text-slate-900">
                  Performance Prediction Showcase
                </h2>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Instead of fragile point guesses or raw follower counts, CREATORIQ AI outputs calibrated 80% &amp; 90%
                  conformal intervals and separates model confidence from creator data depth.
                </p>
              </div>
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div className="surface-elevated p-3.5">
                  <p className="text-xs font-medium text-slate-500">Validation Split</p>
                  <p className="font-semibold text-slate-900 mt-1">Chronological Holdout</p>
                  <p className="text-xs text-slate-500 mt-0.5">Older posts → future posts</p>
                </div>
                <div className="surface-elevated p-3.5">
                  <p className="text-xs font-medium text-slate-500">Interval Calibration</p>
                  <p className="font-semibold text-slate-900 mt-1">Split Conformal (CQR)</p>
                  <p className="text-xs text-slate-500 mt-0.5">Empirical coverage tracked</p>
                </div>
              </div>
              <Link
                href="/workspace?tab=evaluation"
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-indigo-600 hover:text-indigo-700 transition-colors"
              >
                <span>View Full 4-Check EnCode Evaluation</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>

            <div className="surface-card p-6 space-y-5">
              <div className="space-y-1.5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-violet-600">
                  Mathematical Allocation
                </p>
                <h2 className="text-xl font-semibold tracking-tight text-slate-900">Constrained Budget Optimizer</h2>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Compare ₹10,00,000 vs ₹6,00,000 allocations live using SciPy HiGHS MILP optimization. Prevents
                  over-spending on single Mega creators and beats naive Most-Followed selection under identical budgets.
                </p>
              </div>
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div className="surface-elevated p-3.5">
                  <p className="text-xs font-medium text-slate-500">Hard Constraints</p>
                  <p className="font-semibold text-slate-900 mt-1">Spend ≤ Budget &amp; ≤35% Cap</p>
                  <p className="text-xs text-slate-500 mt-0.5">Zero budget overflow guarantee</p>
                </div>
                <div className="surface-elevated p-3.5">
                  <p className="text-xs font-medium text-slate-500">Manager Controls</p>
                  <p className="font-semibold text-slate-900 mt-1">Pin, Exclude &amp; Rebalance</p>
                  <p className="text-xs text-slate-500 mt-0.5">Old vs New Plan diffing</p>
                </div>
              </div>
              <Link
                href="/workspace?tab=optimizer"
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-violet-600 hover:text-violet-700 transition-colors"
              >
                <span>Open Interactive Budget Optimizer</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </section>

        {/* Trust & Explainability */}
        <section id="explainability" className="border-t border-slate-200 bg-white py-16">
          <div className="mx-auto max-w-7xl px-4 sm:px-6">
            <div className="surface-card bg-slate-50/70 p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
              <div className="space-y-3 max-w-2xl">
                <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-700">
                  <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Scientific Honesty &amp; Explainability</span>
                </div>
                <h2 className="text-2xl font-bold tracking-tight text-slate-900">
                  No Fake Metrics. No Unexplained Black Boxes.
                </h2>
                <ul className="grid gap-2.5 sm:grid-cols-2 text-sm text-slate-600 pt-1">
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" aria-hidden="true" />
                    <span>Zero LLM-invented forecast numbers</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" aria-hidden="true" />
                    <span>All creator identifiers anonymized</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" aria-hidden="true" />
                    <span>Rejected alternatives clearly justified</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                    <span>Simulated INR fees explicitly labeled</span>
                  </li>
                </ul>
              </div>
              <Link
                href="/workspace"
                className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-6 py-3 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 transition-colors"
              >
                <span>Open Full SaaS Workspace</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-white py-6 text-xs text-slate-500">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 sm:px-6">
          <p>CREATORIQ AI — EnCode 2027 (IIT Guwahati · Live2.ai Challenge). Public CC0 &amp; CC-BY-4.0 datasets.</p>
          <div className="flex items-center gap-5 font-medium">
            <Link href="/workspace" className="hover:text-slate-900 transition-colors">
              Workspace
            </Link>
            <Link href="/workspace?tab=evaluation" className="hover:text-slate-900 transition-colors">
              Model Evaluation
            </Link>
            <Link href="/workspace?tab=settings" className="hover:text-slate-900 transition-colors">
              Settings
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
