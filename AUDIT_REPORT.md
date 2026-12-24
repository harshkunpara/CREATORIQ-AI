# CREATORIQ AI — Full Technical Architecture, ML & Security Audit Report

**Initial Audit Date:** 2026-12-25  
**Phase 2 Critical Engineering Remediation:** Completed & verified locally via pytest, Next.js build/lint, Docker (`python:3.14.6-slim`), and live PostgreSQL 17 container integration.  
**Audit Ground Rules:** Zero fabricated metrics; every classification and test outcome reflects direct source inspection and executed commands.

---

## 1. Existing Architecture Overview

| Layer | Technology | Key Files |
|---|---|---|
| **Frontend** | Next.js `16.5.3` (App Router, Turbopack), React `19.3.1`, TypeScript, Tailwind CSS `4.3.3`, Recharts `3.11.3`, Lucide Icons | `frontend/src/app/page.tsx`, `frontend/src/app/workspace/page.tsx`, `frontend/src/components/workspace/*.tsx`, `frontend/src/lib/api.ts`, `frontend/vercel.json` |
| **Backend** | Python `3.14.6`, FastAPI `0.168.4`, Uvicorn `0.58.0`, Pydantic `2.14.4` | `backend/app/main.py`, `backend/app/routers/*.py`, `backend/app/services/*.py`, `backend/app/schemas.py` |
| **AI / NLU** | `google-genai` `3.12.0` (`gemini-helium` Interactions API + Pydantic JSON schema) + deterministic regex/NLP fallback | `backend/app/services/nlu.py`, `backend/app/services/orchestrator.py` |
| **ML & Optimization** | `xgboost` `3.5.0`, `scikit-learn` `1.10.0`, `scipy` `1.18.1` (`milp` HiGHS), `pandas` `3.1.2`, `joblib` `1.6.0` | `ml/__init__.py`, `ml/train_influencer_intel.py`, `ml/train_auditor.py`, `ml/evaluate_encode_checks.py`, `backend/app/services/budget_optimizer.py` |
| **Persistence** | Supabase / PostgreSQL (`psycopg` `3.3.11`, strict production requirement) & local dev SQLite (`creatoriq.db`) | `backend/app/db.py`, `supabase_schema.sql`, `supabase/migrations/001_initial_schema.sql`, `supabase/migrations/002_schema_alignment.sql` |
| **Exports & Docs** | `reportlab` `5.2.0`, `matplotlib` `3.11.2`, `av` `19.1.0`, `pyttsx3` `2.99` | `backend/app/services/report_export.py`, `docs/generate_report.py`, `docs/generate_demo_video.py` |

---

## 2. Feature-by-Feature Classification Matrix (16 Audit Dimensions)

| # | Audit Area | Classification | Verified Evidence & Observations |
|---|---|---|---|
| 1 | Frontend pages, components & navigation | **Fully implemented and working** *(build/lint verified; live Chrome click-through blocked by remote debugging disabled)* | Landing page + Workspace (`workspace/page.tsx`) with all 11 modules, `<dialog>` modals, theme toggle, and Recharts visualizations compile with 0 ESLint/TS errors. |
| 2 | Backend APIs & actual connectivity | **Fully implemented and working** | 17 REST endpoints including `DELETE /api/campaign/{id}`, live DB health ping in `/api/health`, strict validation, and verified FastAPI `TestClient` + Docker HTTP execution. |
| 3 | Database configuration & persistence | **Fixed & Verified (Local + Docker Postgres 17; Remote Supabase awaits SQL run + `DATABASE_URL`)** | Unified schema (`supabase_schema.sql`, migrations `001` & `002`, `db.py`) across all 5 tables (`creators`, `campaigns`, `campaign_revisions`, `app_settings`, `model_evaluations`). Persists revisions, settings, approvals, and deletions; refuses SQLite fallback when `DATABASE_URL` fails or `APP_ENV=production` lacks `DATABASE_URL`. |
| 4 | Authentication | **Not implemented** | No user login UI, session cookies, or JWT middleware in FastAPI/Next.js yet. Supabase RLS policies are defined in `supabase_schema.sql` for future multi-tenant Supabase Auth wiring. |
| 5 | Trend Scout agent implementation | **Fully implemented and working** *(with temporal-gap caveat)* | `TrendScoutService` computes monthly niche metrics, historical shifts, custom damped Holt forecasts, confidence tiers, and Q2 2026 QoQ benchmarks. |
| 6 | Influencer Intel agent implementation | **Fully implemented and working** | `InfluencerIntelService` runs `joblib` inference (`XGBoost Regressor` + CQR intervals), counterfactual attributions, `what_could_go_wrong` diagnostics, and uncertainty tiers. |
| 7 | Campaign Auditor agent implementation | **Fully implemented and working** | `CampaignAuditorService` uses a trained 220-tree `IsolationForest` + peer z-scores, flags `INSUFFICIENT_EVIDENCE` (`<4` posts), and frames outputs as non-accusatory risk signals. |
| 8 | Actual ML model training & inference | **Fully implemented and working** *(live Gemini LLM baseline unexecuted)* | Chronological train/cal/test split (`13,167 / 3,038 / 4,052`), zero leakage, beats Recent-3 Avg on `log_RMSE` (`0.9022` vs `0.9193`), 80%/90% CQR coverage (`77.74%` / `88.57%`). LLM baseline ran in `offline_prompt_proxy` mode without `GEMINI_API_KEY`. |
| 9 | Dataset sources & preprocessing | **Fully implemented and working** *(pricing/followers simulated; raw JSONL hygiene open)* | `data/fetch_and_clean.py` deduplicates CC0 YouTube datasets (`27,823` posts, `5,073` anonymized creators) + CC-BY-4.0 Dexfluence benchmarks (`613` matched; `4,460` calibrated proxies). `data/raw/dexfluence_creators.jsonl` remains in git history from `eff6d17`. |
| 10 | Budget optimization calculations | **Fully implemented and working** | `optimize_campaign_budget()` solves MILP via `scipy.optimize.milp` (HiGHS), enforcing `allocated <= budget_inr`, concentration caps, risk gates, `1x`/`2x` deliverables, and Most-Followed baseline comparison. |
| 11 | Campaign creation & editing | **Partially implemented** | Natural-language creation, approval, deletion (`DELETE /api/campaign/{id}`), deliverable toggles, and exclusion recalculation work. Pending Priority 1: creator pin UI (`pinned_creator_ids`), in-place prompt editing, and accumulated exclusions in `RecommendationsView`. |
| 12 | Dynamic budget recalculation | **Fully implemented and working** *(minor state sync & revision-UI gaps)* | `/api/campaign/recalculate` + `BudgetOptimizerView.tsx` recompute MILP portfolios and diff metrics. Pending Priority 1: auto-sync `budgetInr` on campaign switch and display `revisions` timeline in `CampaignHistoryView`. |
| 13 | Error handling & loading states | **Partially implemented** | `CommandCenterView`, `BudgetOptimizerView`, and `SettingsView` render loading & error alerts cleanly. Remaining 6 views lack explicit error banners (Priority 1). |
| 14 | API key & environment variable security | **Fixed (Single-Workspace Hardened; Auth Still Pending)** | Eliminated process-global `gemini_api_key` mutation (`POST /api/settings` rejects keys with `422`), moved user keys strictly to browser `sessionStorage` + per-request `X-Gemini-Api-Key` header, enforced non-wildcard CORS with `allow_credentials=False`, added input regex validators & security headers, sanitized exception logs, and moved real Supabase URL/key out of `.env.example` into `.gitignore`d `.env`. Multi-user auth/RBAC remains `Not implemented`. |
| 15 | Deployment readiness | **Fixed & Container-Verified (Local Docker + Postgres 17); Live Cloud Pending** | `backend/Dockerfile` (`python:3.14.6-slim`, `libgomp1`, `COPY ml ./ml`, `.dockerignore`), pinned `backend/requirements.txt`, `.python-version`, `render.yaml` (`PYTHON_VERSION: 3.14.6`), and `frontend/vercel.json` (`Root Directory = frontend`) are consistent and container-tested. |
| 16 | GitHub documentation & reproducibility | **Updated & Reproducible locally** | `supabase_schema.sql`, updated `README.md`, `docs/DEPLOYMENT.md`, `docs/ARCHITECTURE.md`, and `backend/app/verify_supabase_db.py` committed cleanly; live Supabase schema execution & cloud deployment remain manual post-setup steps. |

---

## 3. Priority 0 Fixes Completed (Phase 2)

1. **Docker ML Packaging & Startup (`backend/Dockerfile`, `.dockerignore`, `ml/__init__.py`):**
   - Pinned base image to `FROM python:3.14.6-slim` (matching `ml/artifacts/*.joblib`), added `libgomp1` for XGBoost/Scikit-learn OpenMP kernels, copied full `ml/` package + `data/processed/` + `backend/`, added `.dockerignore`, non-root `appuser`, and `/api/health` `HEALTHCHECK`.
2. **Supabase / PostgreSQL Unification (`supabase_schema.sql`, `supabase/migrations/001_initial_schema.sql`, `002_schema_alignment.sql`, `backend/app/db.py`, `backend/app/routers/campaign.py`, `backend/app/routers/health.py`, `backend/app/main.py`):**
   - Aligned table & column names across all 5 tables (`creators`, `campaigns`, `campaign_revisions`, `app_settings`, `model_evaluations`), fixed PostgreSQL `get_campaign()` returning hardcoded `"revisions": []`, added `DELETE /api/campaign/{id}` + cascade revision deletion, persisted non-secret settings in `app_settings`, enforced `sslmode="require"` on Supabase hosts, added initial catalog sync (`5,073` creators + `model_evaluations`), added live DB `ping()` to `/api/health`, and disabled silent SQLite fallback whenever `DATABASE_URL` fails or `APP_ENV=production` lacks `DATABASE_URL`.
3. **Security Hardening (`backend/app/config.py`, `schemas.py`, `main.py`, `routers/model_eval.py`, `routers/campaign.py`, `routers/creators.py`, `services/nlu.py`, `services/orchestrator.py`, `frontend/.../SettingsView.tsx`, `.env.example`):**
   - Removed mutable global `gemini_api_key` state (`SettingsUpdateRequest` `extra="forbid"` rejects API keys in body), kept user keys solely in `sessionStorage` + per-request `X-Gemini-Api-Key`, enforced explicit non-wildcard `CORS_ORIGINS` with `allow_credentials=False`, added path/payload validation preventing `Content-Disposition` injection & whitespace bypasses, added HTTP security headers, and moved Supabase values to gitignored `.env` while keeping `.env.example` strictly placeholder-only.
   - *Explicit boundary:* Multi-user authentication and per-tenant API authorization remain unimplemented until Supabase Auth JWT verification is added.
4. **Vercel, Render & Dependency Pinning (`frontend/vercel.json`, `render.yaml`, `.python-version`, `backend/requirements.txt`):**
   - Removed broken root `vercel.json` and placed `frontend/vercel.json` (`framework: "nextjs"`, `npm ci`, `npm run build`, `.next`) matching `Root Directory = frontend`.
   - Pinned `PYTHON_VERSION=3.14.6` across `.python-version`, `render.yaml`, and `backend/Dockerfile`, and pinned exact versions (including `psycopg[binary]==3.3.11`) in `backend/requirements.txt`.

---

## 4. Remaining Scope (Pending Priority 1 & 2 / Manual Steps)

1. **Hosted Supabase Activation (Manual User Step + Final Live Check):**
   - Run `supabase_schema.sql` in the Supabase Dashboard SQL Editor for project `lwlvyjetnbjfiewniwaq`, set `DATABASE_URL` in `.env`, and run `python -m backend.app.verify_supabase_db` to verify live cloud Supabase persistence.
2. **Priority 1 — Functional & UX Completeness (Next Development Phase):**
   - Accumulate `excluded_creator_ids` across multiple exclusions in `RecommendationsView` / `workspace/page.tsx` and expose creator pinning (`pinned_creator_ids`) in the UI.
   - Sync `BudgetOptimizerView` local state when `activePlan` changes, propagate server settings defaults into workspace forms, render revision history in `CampaignHistoryView`, and add error alerts across the 6 remaining views.
   - Standardize `HIGH_RISK_SIGNAL` penalty (`0.0x`) across `budget_optimizer.py` and `evaluate_encode_checks.py`, and untrack `data/raw/dexfluence_creators.jsonl` if strict raw-tree cleanup is desired.
3. **Priority 2 — Auth, Live Browser QA & Production Cloud Release:**
   - Implement Supabase Auth JWT verification in FastAPI if multi-user tenancy is required.
   - Run Chrome DevTools browser QA across all 11 workspace views once remote debugging is enabled, push commits to `origin/main`, and verify deployed Vercel + Render + Supabase instances.
