# CREATORIQ AI

**Tagline:** *Don't Guess. Predict. Invest. Grow.*  
**Event:** EnCode 2027 | IIT Guwahati | Live2.ai Challenge  
**Category:** AI-Native Influencer Campaign Intelligence & Budget Optimization Platform

---

## 1. Problem Statement & Solution Overview

Brands routinely invest creator marketing budgets based on vanity follower counts without reliable estimates of future post views, audience relevance, engagement authenticity, or budget trade-offs.

**CREATORIQ AI** turns a natural-language campaign brief into an explainable, evidence-backed, and budget-adjustable creator investment plan:

1. **AI Campaign Command Center (NLU):** Extracts product category, target age group, INR budget, optimization objective, and relevant marketing niches using `google-genai` (`gemini-helium`) structured outputs with a transparent deterministic NLP fallback when no API key is set.
2. **Trend Scout Agent:** Performs weekly/monthly topic time-series aggregation, momentum scoring, and Holt damped forecasting paired with Q2 2026 India creator market benchmarks.
3. **Influencer Intel Agent:** Uses chronologically trained **XGBoost / HistGradientBoosting / Random Forest** regressors on strictly causal prior-post features plus **Conformalized Quantile Regression (CQR)** to predict post views, engagements, 80% & 90% calibrated intervals, local feature attributions, and explicit failure risks.
4. **Campaign Auditor Agent:** Runs an **Isolation Forest** + peer-normalized z-score engine to surface statistical engagement anomalies, volatility, and insufficient-history flags as risk signals for due diligence (never unsupported fraud accusations).
5. **Constrained Budget Optimizer:** Solves Mixed-Integer Linear Programming (**SciPy HiGHS `milp`**) to maximize risk-adjusted authentic engagements while enforcing hard budget caps (`spend <= budget`), anti-concentration limits (`<= 35%` per creator), and interactive manager overrides (`₹10,00,000` → `₹6,00,000` → custom recalculation).

---

## 2. Repository Structure

```
.
├── data/
│   ├── fetch_and_clean.py             # Reproducible CC0 & CC-BY-4.0 ingestion & anonymization
│   └── processed/                     # Cleaned parquet tables + dataset_manifest.json
├── ml/
│   ├── __init__.py                    # Package marker for runtime & container imports
│   ├── train_influencer_intel.py      # Chronological train/cal/test ML + CQR intervals
│   ├── train_auditor.py               # Isolation Forest + peer anomaly scorer
│   ├── evaluate_encode_checks.py      # All 4 official EnCode validation checks
│   └── artifacts/                     # Persisted joblib models & encode_evaluation.json
├── backend/
│   ├── app/                           # FastAPI REST API, SQLite/Postgres DB, 3 Agents, MILP
│   ├── tests/                         # Pytest unit, DB, security & full-API test suite
│   ├── Dockerfile                     # Python 3.14.6-slim container (backend + ML + data)
│   └── requirements.txt               # Exact pinned Python 3.14.6 dependencies
├── frontend/                          # Next.js 16 + TypeScript + Tailwind + Recharts UI
│   └── vercel.json                    # Vercel config (set Vercel Root Directory to frontend)
├── supabase/migrations/               # 001_initial_schema.sql, 002_schema_alignment.sql, 003_revision_history_details.sql
├── supabase_schema.sql                # Complete copy-paste schema for Supabase SQL Editor
├── docs/
│   ├── ARCHITECTURE.md
│   ├── DATASET_DOCUMENTATION.md
│   ├── DEPLOYMENT.md
│   ├── generate_report.py             # Reproducible <=5-page PDF report generator
│   └── generate_demo_video.py         # Demo video generator
├── .python-version                    # Pinned Python 3.14.6 runtime
├── .dockerignore
├── .env.example                       # Placeholder environment template
└── render.yaml                        # Render backend deployment blueprint (Python 3.14.6)
```

---

## 3. Reproducible Quickstart (Local Development)

### Step 1: Python Environment & Dataset Ingestion
```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
.\.venv\Scripts\python.exe data\fetch_and_clean.py
```

### Step 2: Train ML Models & Run EnCode Validation Checks
```powershell
.\.venv\Scripts\python.exe ml\train_influencer_intel.py
.\.venv\Scripts\python.exe ml\train_auditor.py
.\.venv\Scripts\python.exe ml\evaluate_encode_checks.py
```

### Step 3: Environment & Database Configuration
- Copy `.env.example` to `.env` (already gitignored).
- **Local Development:** Leave `DATABASE_URL=` blank with `APP_ENV=development` to persist locally in SQLite (`creatoriq.db`).
- **Supabase PostgreSQL (Production or Cloud Sync):**
  1. Execute `supabase_schema.sql` inside **Supabase Dashboard -> SQL Editor -> New Query -> Run**.
  2. Set `DATABASE_URL` in `.env` to your Supabase Pooler connection URI (`?sslmode=require`).
  3. Verify connection, schema parity, catalog sync, and CRUD round-trips:
     ```powershell
     .\.venv\Scripts\python.exe -m backend.app.verify_supabase_db
     ```

### Step 4: Start FastAPI Backend (`http://127.0.0.1:8000`)
```powershell
.\.venv\Scripts\uvicorn.exe backend.app.main:app --host 127.0.0.1 --port 8000
```
API docs available at `http://127.0.0.1:8000/docs`.

### Step 5: Start Next.js Frontend (`http://127.0.0.1:3000`)
```powershell
cd frontend
npm install
npm run dev
```

### Step 6: Run Automated Tests & Docker Verification
```powershell
.\.venv\Scripts\pytest.exe backend\tests -v
docker build -f backend/Dockerfile -t creatoriq-backend:local .
docker run --rm -p 8000:8000 creatoriq-backend:local
```

---

## 4. API Reference

| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/api/health` | Service health, DB ping (`sqlite` / `postgresql`), loaded models, dataset counts |
| `POST` | `/api/campaign/analyze` | Parse natural-language brief & check for material clarifications |
| `POST` | `/api/campaign/generate-plan` | Run all 3 agents + MILP optimizer + save campaign & initial v1 revision |
| `POST` | `/api/campaign/revise-nl` | Parse manager natural-language revision/question via Gemini/NLU, preserve exclusions & re-solve MILP |
| `POST` | `/api/campaign/recalculate` | Re-solve MILP on budget/constraint/pin/exclude changes + persist revision |
| `POST` | `/api/campaign/{id}/restore/{rev_id}` | Restore historical revision snapshot non-destructively as a new forward revision |
| `GET` | `/api/campaign/{id}` | Retrieve saved campaign plan and full revision history |
| `POST` | `/api/campaign/{id}/approve` | Approve & persist final plan |
| `DELETE` | `/api/campaign/{id}` | Delete saved campaign and cascade-delete its revisions |
| `GET` | `/api/campaign/history` | List saved campaigns |
| `GET` | `/api/campaign/{id}/export/pdf` | Download formatted executive PDF brief |
| `GET` | `/api/campaign/{id}/export/csv` | Download creator allocation CSV |
| `GET` | `/api/creators` | Filter & paginate anonymized creator directory |
| `GET` | `/api/creators/{id}` | Deep-dive ML prediction, attributions, history & audit |
| `GET` | `/api/trends` | Niche time-series & Holt damped forecasts |
| `POST` | `/api/agents/trend-scout` | Direct Trend Scout agent query |
| `POST` | `/api/agents/influencer-intel` | Direct Influencer Intel ML inference |
| `POST` | `/api/agents/campaign-auditor` | Direct Campaign Auditor screening |
| `GET` | `/api/model/evaluation` | All 4 EnCode validation checks & dataset manifest |
| `GET` / `POST` | `/api/settings` | Read/persist non-secret defaults; checks optional `X-Gemini-Api-Key` header |

---

## 5. Scientific Honesty, Security & Limitations

- All public dataset creators are **anonymized** (`CR-IN-0001`, etc.).
- Public trending video datasets bias toward higher-performing uploads than typical unpromoted posts.
- Commercial integration prices in INR and follower tiers for unmatched channels are **simulated** using **Dexfluence Q2 2026 Indian Creator Rate Card benchmarks (CC-BY-4.0)** and explicitly labeled throughout the UI and PDF reports.
- Optional user-entered Gemini API keys remain strictly in browser `sessionStorage` and are passed per request via `X-Gemini-Api-Key` (never stored server-side or echoed in API responses/logs).
- Single-workspace deployment does not yet implement end-user login or multi-tenant API JWT authentication (Supabase RLS SQL policies are pre-staged in `supabase_schema.sql`).
- When `GEMINI_API_KEY` is absent, NLU and evaluation baselines run in a transparent deterministic fallback mode without fabricating LLM scores.
