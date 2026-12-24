# CREATORIQ AI — System & ML Architecture

**Tagline:** Don't Guess. Predict. Invest. Grow.  
**Track:** EnCode 2027 | IIT Guwahati | Live2.ai Challenge

## 1. End-to-End Architecture

```
+-----------------------------------------------------------------------------+
| Next.js 16 / React / TypeScript / Tailwind / Recharts (Frontend :3000)      |
|  - Landing Page (Value Prop, 3 Agents, Live ML & Optimizer Preview)         |
|  - 11-Module SaaS Workspace (Command Center -> Optimizer -> Evaluation -> PDF)|
|  - Browser sessionStorage for optional per-request X-Gemini-Api-Key header  |
+--------------------------------------+--------------------------------------+
                                       | Explicit CORS + REST JSON + CSV/PDF (/api/*)
                                       v
+-----------------------------------------------------------------------------+
| FastAPI Backend (:8000, Python 3.14.6 / Docker-ready)                       |
|  - NLU & Revision Copilot: google-genai (gemini-helium, 12s fail-fast) + NLP  |
|  - Multi-Agent Orchestrator (Trend Scout + Influencer Intel + Auditor)      |
|  - Unified Decision Summary + Categorized Rejection Explanations            |
|  - Constrained Budget Optimizer (scipy.optimize.milp HiGHS solver)          |
|  - Unified Repository (Supabase PostgreSQL required in prod; SQLite in dev) |
|    -> Revisions w/ manager_instruction, v1 preservation & non-destructive restore|
|    -> Tables: creators, campaigns, campaign_revisions, app_settings, evals  |
|  - Security Middleware: non-wildcard CORS, X-Frame-Options, nosniff, no key |
|  - Dynamic Export Engine (Campaign Brief PDF + Creator Allocation CSV)      |
+--------------------------------------+--------------------------------------+
                                       | Joblib + Parquet Artifacts
                                       v
+-----------------------------------------------------------------------------+
| Offline Reproducible ML & Data Pipeline (data/ & ml/)                       |
|  - Public Datasets: CC0 YouTube Trending (IN/US/GB 2017-2020) +             |
|                     CC-BY-4.0 Dexfluence Indian Creator Index (2026)        |
|  - Chronological Train / Calibration / Future Test Split (Zero Leakage)     |
|  - Models: Random Forest, HistGradientBoosting, XGBoost, Conformal PI       |
|  - Auditor: Isolation Forest + Peer Z-Score Engagement Anomaly Engine       |
+-----------------------------------------------------------------------------+
```

## 2. Scientific Integrity & Security Principles

1. **Zero LLM Numerical Hallucination:** The LLM (`gemini-helium` via `google-genai >= 3.8.0` Interactions API with Pydantic JSON schema) is strictly scoped to natural-language constraint parsing, narrative synthesis, and the isolated LLM-only evaluation baseline. All predicted views, engagements, prediction intervals, risk anomalies, and INR budgets are computed exclusively by trained Scikit-learn/XGBoost models, statistical estimators, and the MILP solver.
2. **Chronological Validation:** Creators' posts are ordered by `publish_time`. Every feature for post $t$ is computed strictly from posts $< t$. No future trending window features are leaked into pre-publish prediction.
3. **Anonymized Creator Identifiers:** All creator records exposed across the API, database catalog, UI, and reports use anonymized IDs (e.g., `CR-IN-0042`) paired with descriptive niche/region metadata.
4. **Transparent Simulated Commercial Figures:** Public YouTube post datasets do not publish private brand deal prices. Simulated INR integration fees (`estimated_cost_inr`) are grounded in the **Dexfluence Q2 2026 Indian Creator Rate Card Benchmark (CC-BY-4.0)** and explicitly labeled across API schemas, UI cards, and PDF exports.
5. **Non-Accusatory Risk Framing:** Campaign Auditor outputs (`LOW_RISK`, `ELEVATED_RISK_SIGNAL`, `HIGH_RISK_SIGNAL`, `INSUFFICIENT_EVIDENCE`) represent statistical risk signals for campaign due diligence — never assertions of creator fraud.
6. **Non-Fallback Persistence & Secret Isolation:** When `DATABASE_URL` is configured (or `APP_ENV=production`), persistence failures raise explicit errors (`DatabaseError`, HTTP `503`) rather than silently degrading to SQLite. API keys are never accepted by `POST /api/settings`, never stored in global memory or `app_settings`, and never logged or echoed in HTTP responses. Multi-user JWT authentication/RBAC remains future work beyond the current single-workspace backend.
