<h1 align="center"><img src="assets/logos/creatoriq-logo.svg" alt="CreatorIQ AI" width="310"></h1>

<p align="center"><img src="assets/creatoriq-banner.png" alt="CreatorIQ AI campaign intelligence and planning workflow" width="100%"></p>

<p align="center">
  <img src="https://img.shields.io/badge/Frontend-Next.js-111111" alt="Next.js">
  <img src="https://img.shields.io/badge/API-FastAPI-009688" alt="FastAPI">
  <img src="https://img.shields.io/badge/ML-XGBoost-0F6B4F" alt="XGBoost">
  <img src="https://img.shields.io/badge/Optimization-SciPy%20MILP-0F6B4F" alt="SciPy MILP">
</p>

<p align="center">
  <a href="https://creatoriq-ai-pi.vercel.app/">Live application</a> ·
  <a href="https://creatoriq-ai-vsuy.onrender.com/docs">API documentation</a>
</p>

CreatorIQ AI helps Indian marketing teams turn a campaign brief into a reviewable creator portfolio. It combines historical performance estimates, trend analysis, risk signals and constrained budget allocation. Managers can inspect and revise the proposed plan before approval.

## The problem

Follower counts alone do not explain likely engagement, evidence quality or cost. Campaign teams also need to allocate a finite INR budget across creators and revisit that allocation when priorities change.

| Decision | CreatorIQ AI provides |
|---|---|
| Which creators fit the brief? | Niche alignment and creator-level recommendations |
| What performance is plausible? | Predicted views and engagements with intervals |
| How should spend be distributed? | A constrained allocation with creator-level costs |
| What needs review? | Risk signals, evidence limitations and explanations |
| What changes when the budget changes? | Recalculation and revision comparisons |

## Explore the application

Screenshots below were captured from the deployed application at 1440 × 1000. Screens with no active campaign show the application's empty state. Generate or load a plan to inspect its recommendations, allocation and exports.

### Home

The public landing page introduces the planning workflow and links to the workspace.

![CreatorIQ AI landing page](assets/homepage.png)

### Workspace

| Module | Purpose |
|---|---|
| Dashboard | Overview of catalog and active campaign information |
| Campaign Workspace | Enter a brief, generate a plan and review revisions |
| Creator Recommendations | Inspect selected creators and their explanations |
| Budget Optimizer | Adjust constraints and compare allocations |
| Creator Intelligence | Search the creator catalog and inspect details |
| Trend Intelligence | Explore historical and forecast niche trends |
| Campaign Audit | Review statistical risk signals and evidence |
| Prediction Evaluation | Inspect stored model and interval evaluation results |
| Reports & Exports | Download available campaign reports and allocation data |
| Campaign History | Open saved campaigns and review revisions |
| Settings | Manage supported application preferences |

#### <img src="assets/icons/dashboard.svg" width="20" alt=""> Dashboard

![Dashboard with catalog metrics and campaign overview](assets/dashboard.png)

#### <img src="assets/icons/campaign-workspace.svg" width="20" alt=""> Campaign Workspace

Enter a product, audience, goal and budget. Review extracted constraints and generate a plan.

![Campaign brief form](assets/campaign-workspace.png)

#### <img src="assets/icons/creator-recommendations.svg" width="20" alt=""> Creator Recommendations

Review the proposed roster and inspect the reasons for selection once a plan is available.

![Creator recommendations screen before a plan is generated](assets/creator-recommendations.png)

#### <img src="assets/icons/budget-optimizer.svg" width="20" alt=""> Budget Optimizer

Adjust budget and allocation constraints for an active plan.

![Budget optimizer screen](assets/budget-optimizer.png)

### Intelligence

#### <img src="assets/icons/creator-intelligence.svg" width="20" alt=""> Creator Intelligence

Search and filter the catalog, then inspect historical metrics and predictions for a creator.

![Creator intelligence directory](assets/creator-intelligence.png)

#### <img src="assets/icons/trend-intelligence.svg" width="20" alt=""> Trend Intelligence

Compare historical niche engagement with the trend forecast.

![Trend intelligence chart](assets/trend-intelligence.png)

#### <img src="assets/icons/campaign-audit.svg" width="20" alt=""> Campaign Audit

Review risk labels and the supporting evidence. A statistical flag is not proof of fraud.

![Campaign audit screening results](assets/campaign-audit.png)

### Reporting

#### <img src="assets/icons/prediction-evaluation.svg" width="20" alt=""> Prediction Evaluation

Inspect chronological model comparisons and observed interval coverage.

![Prediction evaluation report](assets/prediction-evaluation.png)

#### <img src="assets/icons/reports-exports.svg" width="20" alt=""> Reports & Exports

Export a campaign brief or creator allocation when a campaign is available.

![Reports and exports screen](assets/reports-exports.png)

#### <img src="assets/icons/campaign-history.svg" width="20" alt=""> Campaign History

Open saved plans and inspect their revision history.

![Campaign history screen](assets/campaign-history.png)

### Preferences

#### <img src="assets/icons/settings.svg" width="20" alt=""> Settings

Review available application preferences and default planning constraints.

![Settings screen](assets/settings.png)

## User workflow

~~~mermaid
flowchart LR
    A[Home] --> B[Dashboard]
    B --> C[Campaign brief]
    C --> D[Generate plan]
    D --> E[Creator recommendations]
    E --> F[Budget review]
    F --> G[Audit and evidence review]
    G --> H[Manager approval]
    H --> I[Reports and history]
    F -->|Revise constraints| D
~~~

A manager can adjust the budget, change risk tolerance, or pin and exclude creators where supported. Recalculation creates an updated plan for review. Approval and saved revisions are available in the campaign workflow.

## Specialist agents

| Agent | Responsibility |
|---|---|
| Trend Scout | Summarizes niche momentum and forecasts historical engagement trends using damped Holt forecasting. |
| Influencer Intel | Estimates creator views and engagements using trained regressors and calibrated prediction intervals. |
| Campaign Auditor | Combines anomaly scoring and peer comparisons to flag risk signals and insufficient evidence. |

~~~mermaid
flowchart TD
    B[Campaign constraints] --> T[Trend Scout]
    B --> I[Influencer Intel]
    B --> A[Campaign Auditor]
    T --> O[Campaign orchestrator]
    I --> O
    A --> O
    O --> M[MILP allocation]
    M --> P[Explainable campaign plan]
~~~

The orchestrator combines agent outputs and applies campaign constraints before returning the plan. Optional Gemini-assisted language processing is separate from numerical prediction and allocation.

## Machine learning and validation

The training pipeline uses historical creator posts and features derived from prior observations. Data is split by time into training, calibration and later test periods. CQR calibration adjusts quantile prediction intervals using the calibration set.

~~~mermaid
flowchart TD
    A[Public post data] --> B[Clean and deduplicate]
    B --> C[Historical features]
    C --> D[Chronological split]
    D --> E[Training set]
    D --> F[Calibration set]
    D --> G[Test set]
    E --> H[Train regressors]
    H --> I[CQR calibration]
    F --> I
    I --> J[Evaluate intervals]
    G --> J
~~~

The stored [evaluation report](ml/artifacts/encode_evaluation.json) records 20,257 eligible sequential posts.

| Split | Records |
|---|---:|
| Training | 13,167 |
| Calibration | 3,038 |
| Test | 4,052 |

| Held-out measure | Reported result |
|---|---:|
| XGBoost log RMSE | 0.9022 |
| Recent-average baseline log RMSE | 0.9193 |
| Observed coverage for 80% intervals | 77.74% |
| Observed coverage for 90% intervals | 88.57% |

These are historical experimental results, not guarantees of future performance. The report also includes an offline prompt proxy for the language-model baseline. It was not a live Gemini evaluation.

## Budget optimization and risk review

The SciPy MILP solver selects allocations under the campaign budget, creator concentration limits and risk policy. Estimated costs and predicted engagement inform the objective. Risk signals and insufficient history are surfaced for review.

~~~mermaid
flowchart LR
    B[Budget] --> C[Constraints]
    P[Creator predictions] --> S[MILP solver]
    R[Risk signals] --> C
    C --> S
    S --> A[Creator allocations]
    A --> M[Manager review]
    M -->|Revise| C
~~~

The auditor uses Isolation Forest and peer-based statistics. Elevated or high risk labels indicate signals for due diligence. Creators with limited historical posts can be marked as having insufficient evidence.

## System architecture

~~~mermaid
flowchart TD
    U[Campaign manager] --> F[Next.js frontend]
    F <-->|HTTP JSON| A[FastAPI application]
    A --> O[Campaign orchestrator]
    O --> T[Trend Scout]
    O --> I[Influencer Intel]
    O --> R[Campaign Auditor]
    I --> M[Trained models and CQR artifacts]
    T --> O
    R --> O
    O --> S[SciPy MILP]
    A <--> D[Persistence]
    D --> P[PostgreSQL or local SQLite]
    S --> A
    A --> E[PDF and CSV exports]
~~~

The frontend is deployed on Vercel and the backend on Render. The repository supports PostgreSQL through Supabase and local SQLite persistence for development.

## Technology stack

| Layer | Technologies |
|---|---|
| Frontend | <img src="assets/logos/nextdotjs.svg" width="20" alt=""> Next.js · <img src="assets/logos/react.svg" width="20" alt=""> React · <img src="assets/logos/typescript.svg" width="20" alt=""> TypeScript |
| Styling and charts | <img src="assets/logos/tailwindcss.svg" width="20" alt=""> Tailwind CSS · Recharts |
| Backend | <img src="assets/logos/python.svg" width="20" alt=""> Python · <img src="assets/logos/fastapi.svg" width="20" alt=""> FastAPI |
| Models | XGBoost · <img src="assets/logos/scikitlearn.svg" width="20" alt=""> scikit-learn · CQR |
| Optimization | <img src="assets/logos/scipy.svg" width="20" alt=""> SciPy MILP |
| Persistence | <img src="assets/logos/postgresql.svg" width="20" alt=""> PostgreSQL · <img src="assets/logos/supabase.svg" width="20" alt=""> Supabase · SQLite |
| Optional language integration | <img src="assets/logos/googlegemini.svg" width="20" alt=""> Google Gemini |
| Hosting | <img src="assets/logos/vercel.svg" width="20" alt=""> Vercel · <img src="assets/logos/render.svg" width="20" alt=""> Render |
| Documentation capture | Playwright |

## Data and limitations

The [dataset manifest](data/processed/dataset_manifest.json) reports 27,823 deduplicated posts and 5,073 anonymized creators. Sources include CC0 YouTube trending datasets and the CC-BY-4.0 Dexfluence Indian Creator Index. The manifest records 613 exact benchmark matches. Unmatched follower counts use calibrated proxies.

Trending posts are a selected sample and may not represent ordinary uploads. Creator fees are simulated using benchmark rate cards, not private sponsorship prices. Audience estimates should be treated as estimates. See the [dataset documentation](docs/DATASET_DOCUMENTATION.md) for sources and preprocessing.

## Run locally

Prerequisites include Python 3.14.6, Node.js and npm. The repository contains processed data and model artifacts used by the application.

From the repository root, start the backend in PowerShell.

~~~powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
.\.venv\Scripts\python.exe -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8000
~~~

In a second terminal, start the frontend.

~~~powershell
cd frontend
npm install
npm run dev
~~~

Open [localhost:3000](http://localhost:3000) or the local [API documentation](http://127.0.0.1:8000/docs).

### Runtime configuration

The frontend uses <code>NEXT_PUBLIC_API_BASE_URL</code> to select the API origin and defaults to <code>http://127.0.0.1:8000</code>. Set it to the backend origin for another environment. Backend persistence can use a configured PostgreSQL database or local SQLite in development. Gemini-assisted parsing is optional; the application also has a deterministic parsing path.

### Rebuild data and models

The ingestion and training scripts are separate from the normal application startup.

~~~powershell
.\.venv\Scripts\python.exe data\fetch_and_clean.py
.\.venv\Scripts\python.exe ml\train_influencer_intel.py
.\.venv\Scripts\python.exe ml\train_auditor.py
.\.venv\Scripts\python.exe ml\evaluate_encode_checks.py
~~~

## API reference

The live [Swagger UI](https://creatoriq-ai-vsuy.onrender.com/docs) provides request and response schemas. Representative endpoints include

| Method | Path | Purpose |
|---|---|---|
| GET | /api/health | Service and catalog summary |
| POST | /api/campaign/analyze | Extract campaign constraints |
| POST | /api/campaign/generate-plan | Generate a plan |
| POST | /api/campaign/recalculate | Recalculate allocations |
| POST | /api/campaign/revise-nl | Interpret a revision instruction |
| GET | /api/campaign/history | List saved campaigns |
| GET | /api/creators | Search the creator catalog |
| GET | /api/trends | Retrieve trend forecasts |
| POST | /api/agents/campaign-auditor | Run risk screening |
| GET | /api/model/evaluation | Retrieve evaluation artifacts |

Campaign endpoints also support approval, revision restoration, deletion and PDF/CSV exports. The backend root currently returns 404; use the documentation endpoint above.

## Repository map

~~~text
frontend/       Next.js application and workspace views
backend/        FastAPI routes and planning services
data/           Dataset ingestion and processed data
ml/             Training scripts and evaluation artifacts
supabase/       Database migrations
docs/           Architecture, dataset and deployment notes
assets/         README screenshots, banner and icons
~~~

## Project highlights

- Explainable recommendations with uncertainty intervals.
- INR allocation under budget and concentration constraints.
- Human review, recalculation and revision history.
- Separate model evaluation and campaign risk views.
- PDF and CSV campaign exports.

## Future work

Potential extensions include multi-user collaboration, broader creator data coverage and additional campaign outcome feedback. These are roadmap ideas and are not presented as shipped features.

## Credits

CreatorIQ AI was developed for the EnCode 2027 challenge context at IIT Guwahati. Dataset attribution belongs to the sources listed in the dataset documentation. Technology marks are the property of their respective owners. README technology icons are from [Simple Icons](https://simpleicons.org/) and module icons use [Lucide](https://lucide.dev/).

---

<img src="assets/logos/creatoriq-logo.svg" alt="CreatorIQ AI" width="155"> · Creator campaign planning and optimization
