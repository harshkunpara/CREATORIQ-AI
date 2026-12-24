"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  ArrowRight,
  BarChart3,
  BrainCircuit,
  CheckCircle2,
  Cpu,
  Layers,
  LineChart,
  Lock,
  PieChart,
  ShieldCheck,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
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
    <div className="min-h-dvh flex flex-col">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5 font-bold tracking-tight">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-violet-600 text-white shadow-sm">
              <BrainCircuit className="h-5 w-5" aria-hidden="true" />
            </span>
            <span className="text-base sm:text-lg">
              CREATORIQ <span className="text-blue-500">AI</span>
            </span>
          </Link>

          <nav aria-label="Primary" className="hidden md:flex items-center gap-6 text-sm font-medium text-muted">
            <a href="#workflow" className="hover:text-[var(--text-primary)] transition-colors">
              How It Works
            </a>
            <a href="#agents" className="hover:text-[var(--text-primary)] transition-colors">
              3 Specialist Agents
            </a>
            <a href="#forecasting" className="hover:text-[var(--text-primary)] transition-colors">
              ML & Optimizer
            </a>
            <a href="#explainability" className="hover:text-[var(--text-primary)] transition-colors">
              Trust & Explainability
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            <ThemeToggle compact />
            <Link
              href="/workspace"
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-4 py-2 text-sm font-semibold text-white shadow-md hover:opacity-95 transition-opacity"
            >
              <span>Launch Workspace</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </header>

      <main id="main-content" className="flex-1">
        {/* Hero */}
        <section className="relative overflow-hidden border-b border-[var(--border-subtle)] bg-gradient-to-b from-blue-950/15 via-transparent to-transparent py-14 sm:py-20">
          <div className="mx-auto grid max-w-7xl gap-10 px-4 sm:px-6 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-6 space-y-6">
              <div className="inline-flex items-center gap-2 rounded-full border border-blue-500/35 bg-blue-500/10 px-3.5 py-1 text-xs font-semibold text-blue-600 dark:text-blue-300">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                <span>EnCode 2027 · IIT Guwahati · Live2.ai Challenge</span>
              </div>

              <h1 className="text-4xl font-extrabold tracking-tight sm:text-5xl lg:text-6xl leading-[1.08]">
                Don&apos;t Guess.{" "}
                <span className="bg-gradient-to-r from-blue-500 via-indigo-400 to-violet-500 bg-clip-text text-transparent">
                  Predict. Invest. Grow.
                </span>
              </h1>

              <p className="max-w-xl text-base sm:text-lg text-muted leading-relaxed">
                CREATORIQ AI is an enterprise influencer campaign intelligence and constrained budget optimization
                platform. Describe a marketing objective in plain language and get calibrated ML performance forecasts,
                authenticity risk audits, and a mathematically optimal INR creator portfolio.
              </p>

              <div className="flex flex-wrap items-center gap-3">
                <Link
                  href={launchUrl}
                  className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-6 py-3 text-sm font-bold text-white shadow-lg hover:opacity-95 transition-opacity"
                >
                  <span>Run Sample Sunscreen Brief (₹10L)</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <Link
                  href="/workspace?tab=evaluation"
                  className="inline-flex min-h-12 items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-5 py-3 text-sm font-semibold hover:border-blue-500/60 transition-colors"
                >
                  <BarChart3 className="h-4 w-4 text-blue-500" aria-hidden="true" />
                  <span>Inspect ML Validation</span>
                </Link>
              </div>

              <dl className="grid grid-cols-3 gap-4 pt-4 border-t border-[var(--border-subtle)]">
                <div>
                  <dt className="text-xs font-medium text-muted">Public Posts Indexed</dt>
                  <dd className="text-xl font-bold font-mono">{liveStats.posts.toLocaleString("en-IN")}</dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-muted">Anonymized Creators</dt>
                  <dd className="text-xl font-bold font-mono">{liveStats.creators.toLocaleString("en-IN")}</dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-muted">80% Conformal Coverage</dt>
                  <dd className="text-xl font-bold font-mono text-emerald-500">
                    {liveStats.coverage80 !== null ? `${liveStats.coverage80.toFixed(1)}%` : "Calibrated"}
                  </dd>
                </div>
              </dl>
            </div>

            {/* Interactive Brief Preview Card */}
            <div className="lg:col-span-6">
              <div className="surface-card p-6 shadow-xl space-y-5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-blue-500">
                    Live Multi-Agent Pipeline Preview
                  </span>
                  <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-600 dark:text-emerald-300">
                    Zero-Leakage ML + MILP
                  </span>
                </div>

                <div className="surface-elevated p-4 text-sm leading-relaxed">
                  <p className="text-xs font-semibold text-muted mb-1">Natural Language Campaign Input</p>
                  <p className="font-medium">&ldquo;{DEFAULT_SAMPLE_PROMPT}&rdquo;</p>
                </div>

                <div className="space-y-2.5 text-sm">
                  {[
                    {
                      step: "1. Constraint NLU",
                      detail: "Budget: ₹10,00,000 · Audience: 18–25 College · Goal: Max Authentic Engagement",
                      badge: "Structured Schema",
                    },
                    {
                      step: "2. Trend Scout Agent",
                      detail: "Skincare & Beauty (+3% QoQ India, rising summer routine demand) + Youth Lifestyle (+8%)",
                      badge: "Holt Time-Series",
                    },
                    {
                      step: "3. Influencer Intel Agent",
                      detail: `${liveStats.modelName} predicts post views/engagement + 80% Conformal Intervals`,
                      badge: "Trained ML",
                    },
                    {
                      step: "4. Campaign Auditor Agent",
                      detail: "Isolation Forest screens engagement spikes & flags insufficient history (<4 posts)",
                      badge: "Risk Signals",
                    },
                    {
                      step: "5. MILP Budget Optimizer",
                      detail:
                        liveStats.liftPct !== null
                          ? `Allocates ≤₹10L under 35% cap — +${liveStats.liftPct}% authentic engagement vs Most-Followed`
                          : "Allocates ≤₹10L under 35% cap, beating naive Most-Followed selection",
                      badge: "SciPy HiGHS",
                    },
                  ].map((item) => (
                    <div key={item.step} className="flex items-start justify-between gap-3 rounded-xl border border-[var(--border-subtle)] px-3.5 py-2.5">
                      <div>
                        <p className="font-semibold text-xs sm:text-sm">{item.step}</p>
                        <p className="text-xs text-muted mt-0.5">{item.detail}</p>
                      </div>
                      <span className="shrink-0 rounded-md bg-blue-500/12 px-2 py-0.5 text-[11px] font-semibold text-blue-600 dark:text-blue-300">
                        {item.badge}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Workflow */}
        <section id="workflow" className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
          <div className="max-w-2xl mb-10">
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">How CREATORIQ AI Works</h2>
            <p className="mt-2 text-muted">
              Every recommendation flows through an inspectable multi-agent pipeline where trained ML models and
              mathematical optimization—never hallucinated LLM numbers—govern every rupee allocated.
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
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
                <div key={card.title} className="surface-card p-5 space-y-3">
                  <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-blue-500/12 text-blue-500">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <h3 className="font-bold">{card.title}</h3>
                  <p className="text-sm text-muted leading-relaxed">{card.desc}</p>
                </div>
              );
            })}
          </div>
        </section>

        {/* 3 Specialist Agents */}
        <section id="agents" className="border-y border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40 py-16">
          <div className="mx-auto max-w-7xl px-4 sm:px-6">
            <div className="max-w-2xl mb-10">
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">Three Specialist AI Agents</h2>
              <p className="mt-2 text-muted">
                Independent signal generation with explicit conflict arbitration when high reach collides with anomalous
                engagement patterns.
              </p>
            </div>
            <div className="grid gap-6 lg:grid-cols-3">
              <article className="surface-card p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-blue-500/15 text-blue-500">
                    <TrendingUp className="h-6 w-6" aria-hidden="true" />
                  </span>
                  <span className="text-xs font-mono text-muted">Time-Series Agent</span>
                </div>
                <h3 className="text-lg font-bold">Trend Scout Agent</h3>
                <p className="text-sm text-muted leading-relaxed">
                  Analyzes historical topic engagement trajectories, detects Emerging vs Declining categories, and runs
                  Holt damped linear forecasting anchored by Q2 2026 Indian creator benchmarks.
                </p>
                <ul className="space-y-1.5 text-xs text-muted">
                  <li>• Emerging & declining niche classification</li>
                  <li>• Evidence-tiered trend confidence (High/Moderate/Low)</li>
                  <li>• Regional India language & niche growth cues</li>
                </ul>
              </article>

              <article className="surface-card p-6 space-y-4 border-blue-500/40">
                <div className="flex items-center justify-between">
                  <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-violet-500/15 text-violet-500">
                    <BrainCircuit className="h-6 w-6" aria-hidden="true" />
                  </span>
                  <span className="text-xs font-mono text-muted">Chronological ML Core</span>
                </div>
                <h3 className="text-lg font-bold">Influencer Intel Agent</h3>
                <p className="text-sm text-muted leading-relaxed">
                  Trained strictly on older posts to predict future post views and engagements with Random Forest,
                  HistGradientBoosting, and XGBoost plus Conformalized Quantile Regression intervals.
                </p>
                <ul className="space-y-1.5 text-xs text-muted">
                  <li>• Causal prior-post EWMA, slope, cadence & dispersion</li>
                  <li>• Benchmarked against Recent-Avg & LLM baselines</li>
                  <li>• Local counterfactual feature attributions</li>
                </ul>
              </article>

              <article className="surface-card p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-500">
                    <ShieldCheck className="h-6 w-6" aria-hidden="true" />
                  </span>
                  <span className="text-xs font-mono text-muted">Anomaly & Suitability</span>
                </div>
                <h3 className="text-lg font-bold">Campaign Auditor Agent</h3>
                <p className="text-sm text-muted leading-relaxed">
                  Runs Isolation Forest and peer-normalized engagement z-scores to flag erratic spikes, skewed
                  comment-to-like ratios, and insufficient creator post history.
                </p>
                <ul className="space-y-1.5 text-xs text-muted">
                  <li>• Non-accusatory risk signals (never claims fraud proof)</li>
                  <li>• Explicit insufficient-evidence flags (&lt;4 posts)</li>
                  <li>• Brand-niche suitability & disabled-comment checks</li>
                </ul>
              </article>
            </div>
          </div>
        </section>

        {/* ML & Budget Optimizer Preview */}
        <section id="forecasting" className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="surface-card p-6 space-y-4">
              <h2 className="text-xl font-bold">Performance Prediction Showcase</h2>
              <p className="text-sm text-muted">
                Instead of fragile point guesses or raw follower counts, CREATORIQ AI outputs calibrated 80% &amp; 90%
                conformal intervals and separates model confidence from creator data depth.
              </p>
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div className="surface-elevated p-3.5">
                  <p className="text-xs text-muted">Validation Split</p>
                  <p className="font-bold mt-1">Chronological Holdout</p>
                  <p className="text-xs text-muted mt-0.5">Older posts → future posts</p>
                </div>
                <div className="surface-elevated p-3.5">
                  <p className="text-xs text-muted">Interval Calibration</p>
                  <p className="font-bold mt-1">Split Conformal (CQR)</p>
                  <p className="text-xs text-muted mt-0.5">Empirical coverage tracked</p>
                </div>
              </div>
              <Link href="/workspace?tab=evaluation" className="inline-flex items-center gap-1.5 text-sm font-semibold text-blue-500 hover:underline">
                <span>View Full 4-Check EnCode Evaluation</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>

            <div className="surface-card p-6 space-y-4">
              <h2 className="text-xl font-bold">Constrained Budget Optimizer</h2>
              <p className="text-sm text-muted">
                Compare ₹10,00,000 vs ₹6,00,000 allocations live using SciPy HiGHS MILP optimization. Prevents over-spending
                on single Mega creators and beats naive Most-Followed selection under identical budgets.
              </p>
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div className="surface-elevated p-3.5">
                  <p className="text-xs text-muted">Hard Constraints</p>
                  <p className="font-bold mt-1">Spend ≤ Budget &amp; ≤35% Cap</p>
                  <p className="text-xs text-muted mt-0.5">Zero budget overflow guarantee</p>
                </div>
                <div className="surface-elevated p-3.5">
                  <p className="text-xs text-muted">Manager Controls</p>
                  <p className="font-bold mt-1">Pin, Exclude &amp; Rebalance</p>
                  <p className="text-xs text-muted mt-0.5">Old vs New Plan diffing</p>
                </div>
              </div>
              <Link href="/workspace?tab=optimizer" className="inline-flex items-center gap-1.5 text-sm font-semibold text-violet-500 hover:underline">
                <span>Open Interactive Budget Optimizer</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </section>

        {/* Trust & Explainability */}
        <section id="explainability" className="border-t border-[var(--border-subtle)] bg-[var(--bg-elevated)]/30 py-16">
          <div className="mx-auto max-w-7xl px-4 sm:px-6">
            <div className="surface-card p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
              <div className="space-y-3 max-w-2xl">
                <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-500">
                  <Lock className="h-4 w-4" aria-hidden="true" />
                  <span>Scientific Honesty & Explainability</span>
                </div>
                <h2 className="text-2xl font-bold tracking-tight">No Fake Metrics. No Unexplained Black Boxes.</h2>
                <ul className="grid gap-2 sm:grid-cols-2 text-sm text-muted pt-1">
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" aria-hidden="true" />
                    <span>Zero LLM-invented forecast numbers</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" aria-hidden="true" />
                    <span>All creator identifiers anonymized</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" aria-hidden="true" />
                    <span>Rejected alternatives clearly justified</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" aria-hidden="true" />
                    <span>Simulated INR fees explicitly labeled</span>
                  </li>
                </ul>
              </div>
              <Link
                href="/workspace"
                className="inline-flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-xl bg-blue-600 px-6 py-3 text-sm font-bold text-white shadow-md hover:bg-blue-500 transition-colors"
              >
                <span>Open Full SaaS Workspace</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[var(--border-subtle)] py-6 text-xs text-muted">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 sm:px-6">
          <p>CREATORIQ AI — EnCode 2027 (IIT Guwahati · Live2.ai Challenge). Public CC0 &amp; CC-BY-4.0 datasets.</p>
          <div className="flex items-center gap-4">
            <Link href="/workspace" className="hover:text-[var(--text-primary)]">
              Workspace
            </Link>
            <Link href="/workspace?tab=evaluation" className="hover:text-[var(--text-primary)]">
              Model Evaluation
            </Link>
            <Link href="/workspace?tab=settings" className="hover:text-[var(--text-primary)]">
              Settings
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
