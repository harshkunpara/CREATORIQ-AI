# CREATORIQ AI — Full Technical Architecture, ML & Security Audit Report

**Audit Date:** 2026-12-25  
**Scope:** End-to-end source inspection and test execution across Frontend, Backend APIs, Database/Supabase, Multi-Agent Pipeline, ML Models, Datasets, Budget Optimizer, Security, Deployment Configs, and Submission Deliverables.  
**Audit Ground Rules:** Zero source code modifications performed; every classification and test metric reflects direct code inspection and observed command outputs.

---

## 1. Existing Architecture Overview

| Layer | Technology | Key Files |
|---|---|---|
| **Frontend** | Next.js `16.5.3` (App Router, Turbopack), React `19.3.1`, TypeScript, Tailwind CSS `4.3.3`, Recharts `3.11.3`, Lucide Icons | `frontend/src/app/page.tsx`, `frontend/src/app/workspace/page.tsx`, `frontend/src/components/workspace/*.tsx`, `frontend/src/lib/api.ts` |
| **Backend** | Python `3.14.6`, FastAPI `0.168.4`, Uvicorn `0.58.0`, Pydantic `2.14.4` | `backend/app/main.py`, `backend/app/routers/*.py`, `backend/app/services/*.py`, `backend/app/schemas.py` |
| **AI / NLU** | `google-genai` `3.12.0` (`gemini-helium` Interactions API + Pydantic JSON schema) + deterministic regex/NLP fallback | `backend/app/services/nlu.py`, `backend/app/services/orchestrator.py` |
| **ML & Optimization** | `xgboost` `3.5.0`, `scikit-learn` `1.10.0`, `scipy` `1.18.1` (`milp` HiGHS), `pandas` `3.1.2`, `joblib` `1.6.0` | `ml/train_influencer_intel.py`, `ml/train_auditor.py`, `ml/evaluate_encode_checks.py`, `backend/app/services/budget_optimizer.py` |
| **Persistence** | Local SQLite (`creatoriq.db` via `sqlite3`) + partial PostgreSQL (`psycopg`) branch + Supabase SQL schema | `backend/app/db.py`, `supabase/migrations/001_initial_schema.sql` |
| **Exports & Docs** | `reportlab` `5.2.0`, `matplotlib` `3.11.2`, `av` `19.1.0`, `pyttsx3` `2.99` | `backend/app/services/report_export.py`, `docs/generate_report.py`, `docs/generate_demo_video.py` |

---

## 2. Feature-by-Feature Classification Matrix (16 Audit Dimensions)

| # | Audit Area | Classification | Verified Evidence & Observations |
|---|---|---|---|
| 1 | Frontend pages, components & navigation | **Fully implemented and working** *(build/lint verified; live Chrome click-through blocked by remote debugging disabled)* | Landing page (`frontend/src/app/page.tsx`) + Workspace (`frontend/src/app/workspace/page.tsx`) with all 11 modules (`SidebarNav.tsx`), `<dialog>` modals (`ModalDialog.tsx`), theme toggle (`ThemeToggle.tsx`), and Recharts visualizations compile with 0 ESLint/TS errors. |
| 2 | Backend APIs & actual connectivity | **Fully implemented and working** | 16 REST endpoints across `health.py`, `campaign.py`, `creators.py`, `agents.py`, `model_eval.py`. Verified via `TestClient(app)` in `backend/tests/test_api.py` and running Uvicorn process on `127.0.0.1:8000`. |
| 3 | Database configuration & persistence | **Partially implemented** | SQLite persistence (`campaigns` + `campaign_revisions`) works end-to-end. PostgreSQL/Supabase mode in `backend/app/db.py` has a schema mismatch against `supabase/migrations/001_initial_schema.sql`, returns hardcoded `"revisions": []`, and falls back silently to SQLite on failure. |
| 4 | Authentication | **Not implemented** | No login UI, session cookies, JWT middleware, or per-user authorization in FastAPI/Next.js. `001_initial_schema.sql` defines `(select auth.uid()) = user_id` RLS policies for future Supabase Auth integration. |
| 5 | Trend Scout agent implementation | **Fully implemented and working** *(with temporal-gap caveat)* | `TrendScoutService` computes monthly niche metrics, historical shifts, custom damped Holt linear forecasts (`holt_damped_forecast`), confidence tiers (`High`/`Moderate`/`Low`), and blends with Dexfluence Q2 2026 QoQ benchmarks. |
| 6 | Influencer Intel agent implementation | **Fully implemented and working** | `InfluencerIntelService` runs `joblib` inference (`XGBoost Regressor` + CQR conformal quantiles), counterfactual local feature attributions, `what_could_go_wrong` diagnostics, and separates `model_confidence_tier` / `data_quality_tier` / `recommendation_strength`. |
| 7 | Campaign Auditor agent implementation | **Fully implemented and working** | `CampaignAuditorService` uses a trained 220-tree `IsolationForest` + niche peer z-scores (`eng_rate_peer_z`, `comment_like_peer_z`, `views_cv`, `max_to_median_ratio`, `disabled_rate`), flags `INSUFFICIENT_EVIDENCE` (`<4` posts), and frames outputs strictly as risk signals. |
| 8 | Actual ML model training & inference | **Fully implemented and working** *(live Gemini LLM baseline unexecuted)* | Chronological train/cal/test split (`13,167 / 3,038 / 4,052`), zero leakage, beats Recent-3 Avg on `log_RMSE` (`0.9022` vs `0.9193`), 80%/90% CQR coverage (`77.74%` / `88.57%`). LLM baseline ran in `offline_prompt_proxy` mode (`1.3378` `log_RMSE`) because `GEMINI_API_KEY` is unset. |
| 9 | Dataset sources & preprocessing | **Fully implemented and working** *(pricing/followers simulated; raw JSONL hygiene leak)* | `data/fetch_and_clean.py` deduplicates CC0 YouTube datasets (`27,823` posts, `5,073` anonymized creators) and merges CC-BY-4.0 Dexfluence benchmarks (`613` exact matches; `4,460` calibrated follower proxies). Raw `data/raw/dexfluence_creators.jsonl` was committed in `eff6d17`. |
| 10 | Budget optimization calculations | **Fully implemented and working** | `optimize_campaign_budget()` solves MILP via `scipy.optimize.milp` (HiGHS), strictly enforcing `allocated <= budget_inr`, anti-concentration caps (`<=35%`), risk gates, and 1x/2x deliverable scaling (`1.78x`), plus Most-Followed baseline comparison. |
| 11 | Campaign creation & editing | **Partially implemented** | Natural-language creation, approval, deliverable toggles (`1x`/`2x`), and exclusion recalculation work. Missing: UI control to **pin/add** specific creators (`pinned_creator_ids`), in-place prompt/title editing on saved campaigns, and accumulated exclusions in `RecommendationsView`. |
| 12 | Dynamic budget recalculation | **Fully implemented and working** *(with minor state sync & revision-UI gaps)* | `/api/campaign/recalculate` + `BudgetOptimizerView.tsx` (`₹10L`, `₹6L`, `₹15L`, slider, custom INR) recompute MILP portfolios and diff metrics (`added`, `removed`, `retained`, deltas). Local `budgetInr` state in `BudgetOptimizerView` does not auto-sync when switching campaigns. |
| 13 | Error handling & loading states | **Partially implemented** | `CommandCenterView` and `BudgetOptimizerView` handle loading & errors cleanly. `CreatorIntelView`, `TrendIntelView`, `CampaignAuditView`, `ModelEvalView`, `DashboardView` quick-run, and `SettingsView` lack explicit fetch error alerts or loading indicators. |
| 14 | API key & environment variable security | **Partially implemented** | No committed secrets (`git grep` clean). However, `POST /api/settings` mutates a process-global `RUNTIME_OVERRIDES["gemini_api_key"]` without auth, and `CORS_ORIGINS` fallback allows `["*"]` alongside `allow_credentials=True`. |
| 15 | Deployment readiness | **Broken in Docker / Partially ready for Vercel & Render** | `backend/Dockerfile` omits `ml/train_influencer_intel.py` needed by `influencer_intel.py:18`. Root `vercel.json` conflicts with `frontend/` root directory instructions. `render.yaml` lacks Python version pinning. Not yet deployed to live cloud hosts. |
| 16 | GitHub documentation & reproducibility | **Partially implemented** | `README.md`, `ARCHITECTURE.md`, `DATASET_DOCUMENTATION.md`, `DEPLOYMENT.md`, 2-page PDF report, and 123s narrated MP4 demo exist locally. Branch `main` is 4 commits ahead of `origin/main` (unpushed); `av`/`pyttsx3` used by demo script are absent from `backend/requirements.txt`. |

---

## 3. Observed Automated Verification Results (Run 2026-12-25)

| Check | Command | Observed Result |
|---|---|---|
| **Backend Pytest Suite** | `.\.venv\Scripts\python.exe -m pytest backend\tests -v` | **7/7 PASSED** in `16.97s` (`test_agents.py`, `test_api.py`, `test_ml_pipeline.py`, `test_optimizer.py`) |
| **Frontend ESLint** | `cd frontend; npm run lint` | **PASSED** (Exit code `0`, 0 errors, 0 warnings) |
| **Frontend Production Build** | `cd frontend; npm run build` | **PASSED** (`Next.js 16.5.3`, TypeScript finished in `8.1s`, static routes `/` and `/workspace` built) |
| **Git Secret Scan** | `git grep -n -E "(AIza...\|sk-...\|supabase_service_role\|eyJhbGciOi)"` | **0 secrets found** across tracked source files |
| **Live Chrome DevTools QA** | `browser` subagent -> `http://127.0.0.1:3000` | **BLOCKED** (`DevToolsActivePort` missing — Chrome remote debugging not enabled on host) |

---

## 4. Detailed Findings by Section

### A. Completed Functionality
- Complete Next.js 16 landing page and 11-module workspace UI (`Dashboard`, `Campaign Workspace`, `AI Recommendations`, `Creator Intelligence`, `Trend Intelligence`, `Campaign Audit`, `Budget Optimizer`, `Prediction Evaluation`, `Reports & Exports`, `Campaign History`, `Settings`) with Light/Dark/System `color-scheme` support and native `<dialog>` modals.
- FastAPI REST backend with 16 documented routes, Pydantic v2 validation, dynamic ReportLab PDF brief & CSV exports, and SQLite persistence.
- End-to-end chronological ML pipeline (`XGBoost Regressor`, `HistGradientBoosting`, `RandomForest`, `Ridge`, split CQR 80%/90% intervals, counterfactual feature attributions), Isolation Forest auditor, Holt trend forecaster, and SciPy HiGHS MILP budget optimizer.
- Official EnCode deliverables generated locally from verified artifacts: 2-page PDF (`docs/CREATORIQ_AI_EnCode2027_Report.pdf`) and 123s 1080p narrated demo (`docs/CREATORIQ_AI_Demo.mp4`).

### B. Missing Functionality
1. **Creator Pin / Add Flow in UI:** Backend `CampaignRecalculateRequest.pinned_creator_ids` exists, but neither `CreatorIntelView`, `RecommendationsView`, nor `BudgetOptimizerView` provides a UI button to pin/add an alternative creator into the active plan.
2. **In-Place Campaign Editing & Revision Timeline View:** Users cannot edit an existing campaign's brief text/audience in place (`CampaignHistoryView` only reloads the plan), and `GET /api/campaign/{id}`'s `revisions` array is never displayed in the UI.
3. **Authentication / Multi-Tenant Isolation:** No sign-in or JWT protection on API endpoints or workspace routes.
4. **Live Browser End-to-End Verification:** Chrome remote debugging was unavailable during QA, so live browser interactions, Recharts DOM responsiveness, and client download behavior remain unverified in a live browser session.
5. **Cloud Deployment:** Live Vercel, Render, and dedicated Supabase instances have not been provisioned/verified.

### C. Critical & High-Severity Bugs
1. **[CRITICAL — Deployment] `backend/Dockerfile` Missing `ml/` Module (`ModuleNotFoundError`):**
   - `backend/app/services/influencer_intel.py:18` executes `from ml.train_influencer_intel import CATEGORICAL_FEATURES, NUMERIC_FEATURES`.
   - `backend/Dockerfile:8-10` copies `data/processed`, `ml/artifacts`, and `backend`, omitting `ml/train_influencer_intel.py` and `ml/__init__.py`. The Docker container will fail on startup.
2. **[HIGH — Persistence] PostgreSQL / Supabase Schema Divergence (`db.py` vs `001_initial_schema.sql`):**
   - `supabase/migrations/001_initial_schema.sql` creates `public.creators`, `public.campaigns` (`uuid`), `public.campaign_revisions`, and `public.model_evaluations`.
   - `backend/app/db.py:72-97` creates different tables (`creatoriq_campaigns` with `TEXT` primary keys and `creatoriq_campaign_revisions`), `db.py:254-275` returns `"revisions": []` hardcoded in the Postgres branch, and connection failures silently degrade to SQLite.
3. **[HIGH — Optimizer UX] `RecommendationsView` Overwrites Exclusions (`workspace/page.tsx:107-120`):**
   - Clicking `"Remove & Rebalance"` on a creator sends `excluded_creator_ids: [creatorId]` and resets `max_creator_share_pct: 35`, `risk_tolerance: "moderate"`. Removing a second creator drops the first exclusion, allowing the previously removed creator to re-enter the portfolio.
4. **[MEDIUM — Optimizer Constraints] `pinned_creator_ids` Soft vs. Hard Constraint (`budget_optimizer.py:173-179`):**
   - `lb_rows.append(0.0)` relies on a `1e9` objective bonus instead of a strict constraint, and `count_row` enforces `<= 10` creators without surfacing an explicit infeasibility warning if a user pins >10 creators or exceeds budget.
5. **[MEDIUM — Settings Synchronization] `SettingsView` Guardrails Ignored by Workspace:**
   - `POST /api/settings` updates `RUNTIME_OVERRIDES["default_max_creator_share_pct"]` and `RUNTIME_OVERRIDES["default_risk_tolerance"]`, but `CommandCenterView.tsx:52-53`, `BudgetOptimizerView.tsx:39-40`, and `CampaignGenerateRequest` ignore those server overrides and hardcode `35%` / `"moderate"`.
6. **[MEDIUM — Race Condition & Silent Errors] Frontend State Gaps:**
   - `workspace/page.tsx:79-89` fires `generatePlan` silently when `?prompt=` is present without showing a loading state in `CommandCenterView`.
   - `CreatorIntelView`, `TrendIntelView`, `CampaignAuditView`, `ModelEvalView`, `SettingsView`, and `DashboardView` (`handleQuickSample`) do not render API error banners if requests fail.
   - `BudgetOptimizerView` initializes `budgetInr` once via `useState`, so switching campaigns via `CampaignHistoryView` leaves stale budget input state until remounted.

### D. Mock / Simulated vs. Real Implementations

| Component | Status | Exact Boundary |
|---|---|---|
| Historical Post Metrics, Timestamps, Categories & Engagement | **Real** | 27,823 deduplicated public records from CC0 YouTube Trending datasets (`IN`, `US`, `GB`). |
| Chronological ML Views/Engagement Forecasts & 80%/90% CQR Intervals | **Real** | Trained `XGBoost Regressor` + `HistGradientBoosting` quantiles serialized via `joblib`. |
| Isolation Forest Risk Signals & Holt Trend Forecasts | **Real** | Fitted 220-tree `IsolationForest` + NumPy Holt linear damped model over monthly niche series. |
| MILP Budget Optimization (`₹10L`, `₹6L`, custom) | **Real** | Live `scipy.optimize.milp` (HiGHS) optimization on every generation/recalculation. |
| Creator Integration Prices (INR) & Unmatched Follower Counts | **Simulated (Explicitly Labeled)** | Grounded in Dexfluence Q2 2026 India Rate Card benchmarks (`CC-BY-4.0`); `613` channels use matched followers and `4,460` use `view_calibrated_proxy`. |
| NLU Parsing & LLM Evaluation Baseline (`GEMINI_API_KEY` unset) | **Deterministic / Proxy Fallback** | Runs real `google-genai` (`gemini-helium`) when key is provided; currently runs `deterministic_fallback` NLU and `offline_prompt_proxy` (`log_RMSE = 1.3378`). |
| Audience Age Demographics (`18-25`) | **Proxy Only** | YouTube trending CSVs contain no viewer age breakdown; age alignment relies on NLU niche/keyword matching. |

### E. Security Issues
1. **Shared Global Key Mutation (`backend/app/routers/model_eval.py:37-46`):** `POST /api/settings` writes user-submitted `gemini_api_key` into process-global `RUNTIME_OVERRIDES` without authentication, creating cross-user key leakage/override risk in multi-user deployments. (`X-Gemini-Api-Key` per-request header already works and should replace global key mutation.)
2. **CORS Fallback (`backend/app/main.py:25-31`):** `allow_origins=settings.cors_origin_list or ["*"]` paired with `allow_credentials=True` violates browser CORS specs if `CORS_ORIGINS` is blank.
3. **Unauthenticated Endpoints:** All campaign CRUD, settings, and export endpoints are publicly accessible without auth tokens.
4. **Raw Creator File in Git History (`eff6d17`):** `data/raw/dexfluence_creators.jsonl` (containing public handles/names) was committed before anonymization; processed tables and all API/UI outputs remain strictly anonymized.

### F. ML and Dataset Gaps
1. **24-Month Temporal Gap (`2018-06` to `2020-07`):** `INvideos` ends June 2018 and `IN_youtube_trending_data` starts July 2020. `days_since_last_post` is capped at `180` days in `ml/train_influencer_intel.py:92`, and `TrendScoutService` applies Holt smoothing across monthly buckets as if 2018-06 and 2020-07 were consecutive months, then splices `2026` Dexfluence QoQ rates (`50%` weight).
2. **Trending Selection Bias:** Public trending datasets capture viral/trending videos rather than median organic creator uploads; `XGBoost` beats `Creator Recent-3 Average` on `log_RMSE` (`0.9022` vs `0.9193`) and raw MAE/RMSE, while `Recent-3 Average` achieves lower `log_MAE` (`0.6479` vs `0.6763`).
3. **Portfolio Cap & Risk Metric Consistency:** `budget_optimizer.py` caps selected creators at `10` and credits `HIGH_RISK_SIGNAL` baseline picks at `0.35x` in `_agg_baseline`, whereas `ml/evaluate_encode_checks.py` has no `10`-creator cap and uses `0.0x` for `HIGH_RISK_SIGNAL`.
4. **Cold-Start Creators:** `3,656` of `5,073` creators (`72.1%`) have `<4` trending posts (`INSUFFICIENT_EVIDENCE`), relying on coarse niche/tier priors with wider uncertainty.

### G. Deployment Issues
1. **`backend/Dockerfile`:** Broken until `COPY ml ./ml` (or decoupling `NUMERIC_FEATURES`/`CATEGORICAL_FEATURES` into `backend/app/`) is added.
2. **`vercel.json`:** Placed at repo root while `DEPLOYMENT.md` instructs setting Root Directory to `frontend/`. Either move `vercel.json` into `frontend/` or configure root monorepo build commands.
3. **`render.yaml`:** Missing explicit `PYTHON_VERSION` pinning (`3.12`/`3.14`), risking pickle incompatibility across Python/scikit-learn versions.
4. **Demo Script Dependencies:** `docs/generate_demo_video.py` requires `av` and `pyttsx3`, which are not listed in `backend/requirements.txt` (consider a separate `docs/requirements-media.txt`).

---

## 5. Prioritized Development Roadmap (Pending Your Approval)

### Priority 0 — Critical Fixes (Before Cloud Deploy / Judging)
1. Fix `backend/Dockerfile` to copy `ml/__init__.py` and `ml/train_influencer_intel.py` (or move shared feature schema constants into `backend/app/ml_constants.py`) and verify Docker build + `/api/health`.
2. Align `backend/app/db.py` PostgreSQL queries/tables with `supabase/migrations/001_initial_schema.sql` (or unify table names cleanly) and load `revisions` in the Postgres `get_campaign()` path without swallowing connection errors silently.
3. Remove process-global `gemini_api_key` mutation from `POST /api/settings` (use per-request `X-Gemini-Api-Key` header exclusively when entered in UI) and tighten CORS fallback (`["http://localhost:3000"]`).
4. Fix `vercel.json` placement/config for `frontend/` and pin `PYTHON_VERSION` in `render.yaml`.

### Priority 1 — Functional & UX Completeness
5. Fix exclusion accumulation in `RecommendationsView` / `workspace/page.tsx` and add a **"Pin / Include in Plan"** action in `CreatorIntelView` & `RecommendationsView` wired to `pinned_creator_ids`.
6. Sync `BudgetOptimizerView` state (`budgetInr`, `objective`, `excludedIds`) whenever `activePlan` changes, load server settings defaults into `CommandCenterView` & `BudgetOptimizerView`, and render saved `revisions` timeline in `CampaignHistoryView`.
7. Add explicit error banners & retry buttons to `CreatorIntelView`, `TrendIntelView`, `CampaignAuditView`, `ModelEvalView`, `SettingsView`, and `DashboardView` quick-run, plus loading indicator during `?prompt=` auto-launch.
8. Add `ml/__init__.py`, unify `HIGH_RISK_SIGNAL` penalty (`0.0x`) across `budget_optimizer.py` and `evaluate_encode_checks.py`, and remove `data/raw/dexfluence_creators.jsonl` from git tracking (`git rm --cached`) if strict anonymization of git tree is desired.

### Priority 2 — Live Verification & Cloud Release
9. Re-run **Chrome DevTools live browser QA** across all 11 workspace tabs, modals, and CSV/PDF downloads once Chrome remote debugging is enabled (`chrome://inspect/#remote-debugging`).
10. Push commits to `origin/main` (`https://github.com/harshkunpara/CREATORIQ-AI.git`), optionally run live `gemini-helium` evaluation with `GEMINI_API_KEY`, and deploy Frontend (Vercel) + Backend (Render) + Supabase.
