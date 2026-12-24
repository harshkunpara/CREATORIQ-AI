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
│   ├── train_influencer_intel.py      # Chronological train/cal/test ML + CQR intervals
│   ├── train_auditor.py               # Isolation Forest + peer anomaly scorer
│   ├── evaluate_encode_checks.py      # All 4 official EnCode validation checks
│   └── artifacts/                     # Persisted joblib models & encode_evaluation.json
├── backend/
│   ├── app/                           # FastAPI REST API, SQLite/Postgres DB, 3 Agents, MILP
│   ├── tests/                         # Pytest unit & full-API integration suite
│   ├── Dockerfile
│   └── requirements.txt
├── frontend/                          # Next.js 16 + TypeScript + Tailwind + Recharts UI
├── supabase/migrations/               # PostgreSQL / Supabase schema with RLS policies
├── docs/
│   ├── ARCHITECTURE.md
│   ├── DATASET_DOCUMENTATION.md
│   ├── DEPLOYMENT.md
│   ├── generate_report.py             # Reproducible <=5-page PDF report generator
│   └── generate_demo_video.py         # Demo video generator
├── render.yaml                        # Render backend deployment blueprint
└── vercel.json                        # Vercel frontend deployment config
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

### Step 3: Start FastAPI Backend (`http://127.0.0.1:8000`)
```powershell
.\.venv\Scripts\uvicorn.exe backend.app.main:app --host 127.0.0.1 --port 8000
```
API docs available at `http://127.0.0.1:8000/docs`.

### Step 4: Start Next.js Frontend (`http://127.0.0.1:3000`)
```powershell
cd frontend
npm install
npm run dev
```

### Step 5: Run Automated Tests
```powershell
.\.venv\Scripts\pytest.exe backend\tests -v
```

---

## 4. API Reference

| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/api/health` | Service health, loaded models, DB mode, dataset counts |
| `POST` | `/api/campaign/analyze` | Parse natural-language brief & check for material clarifications |
| `POST` | `/api/campaign/generate-plan` | Run all 3 agents + MILP optimizer + save draft campaign |
| `POST` | `/api/campaign/recalculate` | Re-solve MILP on budget/constraint/pin/exclude changes + return diff |
| `POST` | `/api/campaign/{id}/approve` | Approve & persist final plan |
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

---

## 5. Scientific Honesty & Limitations

- All public dataset creators are **anonymized** (`CR-IN-0001`, etc.).
- Public trending video datasets bias toward higher-performing uploads than typical unpromoted posts.
- Commercial integration prices in INR and follower tiers for unmatched channels are **simulated** using **Dexfluence Q2 2026 India Creator Rate Card benchmarks (CC-BY-4.0)** and explicitly labeled throughout the UI and PDF reports.
- When `GEMINI_API_KEY` is absent, NLU and evaluation baselines run in a transparent deterministic fallback mode without fabricating LLM scores.
