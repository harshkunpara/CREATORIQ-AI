# CREATORIQ AI
### The AI-Powered Creator Campaign Intelligence & Optimization Platform

<p align="center">
  **Plan Smarter. Allocate Better. Measure What Matters.**
</p>

<p align="center">
  <img src="assets/creatoriq-banner.png" alt="CREATORIQ AI — AI Campaign Command Center" width="100%">
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Platform-AI%20Marketing%20Intelligence-4F46E5?style=for-the-badge">
  <img src="https://img.shields.io/badge/ML-XGBoost-0D9488?style=for-the-badge">
  <img src="https://img.shields.io/badge/Backend-FastAPI-009688?style=for-the-badge">
  <img src="https://img.shields.io/badge/Frontend-Next.js-111827?style=for-the-badge">
  <img src="https://img.shields.io/badge/Database-Supabase-3ECF8E?style=for-the-badge">
</p>

---

## 01. The Vision

**CREATORIQ AI** is an AI-powered creator campaign intelligence and optimization platform designed to transform how brands plan, evaluate, and optimize influencer marketing campaigns.

Traditional influencer marketing often relies on follower counts, manual research, static spreadsheets, and assumptions about creator performance.

CREATORIQ AI introduces a more intelligent, explainable, and data-driven approach.

It combines specialized AI agents, machine learning-based performance prediction, uncertainty estimation, creator intelligence, risk auditing, and mathematical budget optimization into one unified campaign command center.

Instead of simply recommending popular creators, CREATORIQ AI helps campaign managers understand:

- Which creators are suitable for a campaign?
- How many views and engagements could a campaign generate?
- How should the campaign budget be distributed?
- What risks exist in the proposed creator portfolio?
- How reliable are the predictions?
- How can a campaign plan be adjusted when business priorities change?

**The objective is simple: Make every campaign allocation more informed, explainable, and measurable.**

---

## 02. The Problem

Influencer marketing decisions frequently face five major challenges:

| Challenge | Traditional Approach | CREATORIQ AI Approach |
|---|---|---|
| Creator Discovery | Manual research | Data-driven creator intelligence |
| Performance Estimation | Historical averages | ML-based performance prediction |
| Budget Allocation | Manual spreadsheets | Mathematical optimization |
| Campaign Risk | Manual checking | Automated campaign auditing |
| Decision Transparency | Limited explanations | Explainable recommendations |

A creator with a large following is not necessarily the best investment for every campaign.

CREATORIQ AI focuses on campaign relevance, predicted performance, budget efficiency, diversification, and measurable uncertainty rather than popularity alone.

---

## 03. The Complete Product

### Product Home

[Add your homepage screenshot here]

![CREATORIQ AI Homepage](assets/homepage.png)

The product homepage introduces the campaign intelligence platform, its capabilities, and its unified approach to creator marketing.

### Workspace

The Workspace is the operational center of CREATORIQ AI.

#### Dashboard

![Dashboard](assets/dashboard.png)

A centralized overview of campaign activity, performance indicators, budget utilization, and important campaign insights.

#### Campaign Workspace

![Campaign Workspace](assets/campaign-workspace.png)

Create and manage campaign objectives, define campaign budgets, and coordinate the campaign planning workflow.

#### Creator Recommendations

![Creator Recommendations](assets/creator-recommendations.png)

Explore data-driven creator recommendations based on campaign requirements and predicted performance.

#### Budget Optimizer

![Budget Optimizer](assets/budget-optimizer.png)

Optimize creator allocations under campaign budget constraints and portfolio diversification rules.

### Intelligence

The Intelligence section transforms campaign data into actionable insights.

#### Creator Intelligence

![Creator Intelligence](assets/creator-intelligence.png)

Evaluate creator performance using historical data, machine learning predictions, and uncertainty estimates.

#### Trend Intelligence

![Trend Intelligence](assets/trend-intelligence.png)

Understand historical patterns and forecast campaign-relevant trends using time-series forecasting.

#### Campaign Audit

![Campaign Audit](assets/campaign-audit.png)

Identify potential campaign risks, unusual performance patterns, and insufficient historical evidence.

### Reporting

The Reporting section provides transparency and evaluation capabilities.

#### Prediction Evaluation

![Prediction Evaluation](assets/prediction-evaluation.png)

Evaluate predictive performance through chronological holdout testing, baseline comparisons, and prediction interval calibration.

#### Reports & Exports

![Reports and Exports](assets/reports-exports.png)

Access campaign reporting and available export functionality.

#### Campaign History

![Campaign History](assets/campaign-history.png)

Review previously created campaigns and available campaign records.

### Preferences

#### Settings

![Settings](assets/settings.png)

Configure available application preferences and supported integrations.

---

## 04. How CREATORIQ AI Works

CREATORIQ AI follows a coordinated intelligence workflow.

A campaign manager provides a natural-language campaign objective and budget. Specialized intelligence agents analyze different aspects of the campaign. The machine learning layer estimates creator performance, while the optimization engine constructs a budget-constrained portfolio.

The Campaign Auditor evaluates potential risks before the proposed plan is presented to the manager.

### End-to-End Architecture

```mermaid
flowchart TD
    A["Campaign Manager"] --> B["Campaign Objective + Budget"]
    B --> C["Campaign Intelligence Engine"]

    C --> D["Trend Scout Agent"]
    C --> E["Influencer Intel Agent"]
    C --> F["Campaign Auditor Agent"]

    D --> G["Trend Analysis"]
    E --> H["Creator Performance Prediction"]
    F --> I["Risk & Evidence Assessment"]

    G --> J["Campaign Planning Engine"]
    H --> J
    I --> J

    J --> K["Budget Optimization - MILP"]
    K --> L["Creator Portfolio"]
    L --> M["Predicted Views & Engagement"]
    L --> N["Confidence Intervals"]
    L --> O["Budget Allocation"]

    M --> P["Explainable Campaign Plan"]
    N --> P
    O --> P

    P --> Q["Manager Review & Adjustments"]
    Q --> R["Updated Campaign Plan"]
    R --> S["Reporting & Campaign History"]
```

---

## 05. The Three Specialist AI Agents

CREATORIQ AI uses three specialized intelligence agents to support campaign planning.

### 1. Trend Scout Agent

**Role:** Trend Discovery and Forecasting.

The Trend Scout analyzes historical trend patterns and uses Holt's damped forecasting approach to estimate future trend direction.

Key responsibilities:

- Historical trend analysis.
- Trend forecasting.
- Campaign-relevant trend insights.
- Support for campaign planning decisions.

### 2. Influencer Intel Agent

**Role:** Creator Performance Intelligence.

The Influencer Intel agent uses a trained XGBoost regression model to estimate creator performance.

Key responsibilities:

- Creator performance prediction.
- Historical creator metrics analysis.
- Predicted views and engagement estimation.
- Uncertainty-aware performance intervals.
- Data-driven creator comparisons.

The system uses Conformalized Quantile Regression (CQR) to calibrate prediction intervals.

### 3. Campaign Auditor Agent

**Role:** Campaign Risk and Evidence Assessment.

The Campaign Auditor evaluates creator and campaign-level risk indicators.

Key responsibilities:

- Statistical anomaly detection.
- Creator performance risk identification.
- Evidence sufficiency assessment.
- Portfolio-level risk insights.
- Support for more informed campaign decisions.

The implementation uses Isolation Forest and peer-based statistical checks.

Creators with fewer than four historical posts are treated as having insufficient evidence rather than being automatically classified as risky.

---

## 06. Machine Learning & Prediction Engine

The prediction engine is designed around historical creator performance data.

### Model Architecture

```mermaid
flowchart TD
    A["Historical Creator Post Dataset"] --> B["Data Cleaning"]
    B --> C["Feature Engineering"]
    C --> D["Chronological Dataset Split"]

    D --> E["Training Set"]
    D --> F["Test Set"]
    D --> G["Calibration Set"]

    E --> H["XGBoost Model"]
    H --> I["Performance Predictions"]

    G --> J["CQR Calibration"]
    I --> K["Calibrated Prediction Intervals"]
    J --> K

    F --> L["Model Evaluation"]
    K --> L

    L --> M["Baseline Comparison"]
    M --> N["Prediction Evaluation Dashboard"]
```

### Chronological Validation

To reduce temporal data leakage, the training, testing, and calibration datasets are separated chronologically.

Reported dataset split:

| Dataset | Records |
|---|---:|
| Training | 13,167 |
| Testing | 3,038 |
| Calibration | 4,052 |
| Total | 20,257 |

### Reported Model Evaluation

| Metric | XGBoost | Recent-3 Average |
|---|---:|---:|
| Log RMSE | 0.9022 | 0.9193 |

### Prediction Interval Calibration

| Target Coverage | Observed Coverage |
|---|---:|
| 80% | 77.74% |
| 90% | 88.57% |

These are reported experimental results from the project's evaluation. They should not be interpreted as guaranteed future campaign outcomes.

### Baseline Evaluation

The system supports comparison against historical-average baselines and an LLM baseline evaluation pathway.

The reported offline Gemini proxy achieved a Log RMSE of 1.3378. A live Gemini baseline was not run in that evaluation because the Gemini API key was unavailable.

---

## 07. Budget Optimization Engine

CREATORIQ AI uses mathematical optimization to construct creator portfolios under campaign constraints.

The optimization engine uses **Mixed Integer Linear Programming (MILP)** through SciPy.

### Optimization Workflow

```mermaid
flowchart TD
    A["Campaign Budget"] --> D["Optimization Engine"]
    B["Creator Performance Predictions"] --> D
    C["Creator Costs & Constraints"] --> D
    D --> E["MILP Optimization"]
    E --> F["Budget-Constrained Allocation"]
    F --> G["Creator Portfolio"]
    G --> H["Portfolio Performance Estimates"]
    G --> I["Diversification & Risk Review"]
    H --> J["Final Campaign Plan"]
    I --> J
```

The optimization process considers:

- Campaign budget constraints.
- Predicted creator performance.
- Creator allocation constraints.
- Portfolio diversification.
- Risk policy settings.
- Maximum creator concentration limits.

The platform also supports baseline portfolio comparisons, including a most-followed-creators comparison under the same budget.

---

## 08. Manager-in-the-Loop Intelligence

CREATORIQ AI is designed to support human decision-making rather than replace campaign managers.

The manager can review recommendations, question the proposed plan, and adjust campaign preferences where supported by the application.

The intended workflow is:

1. Define the campaign objective.
2. Provide the campaign budget.
3. Review the proposed creator portfolio.
4. Understand performance predictions and uncertainty.
5. Inspect campaign risks.
6. Adjust campaign requirements.
7. Review the updated allocation.
8. Save and monitor the campaign.

The manager remains responsible for approving campaign decisions.

---

## 09. Technology Stack

| Layer | Technology |
|---|---|
| Frontend | Next.js |
| UI | React, TypeScript, Tailwind CSS |
| Data Visualization | Recharts |
| Backend | Python, FastAPI |
| Machine Learning | XGBoost, scikit-learn |
| Forecasting | Holt's Damped Trend |
| Prediction Calibration | Conformalized Quantile Regression |
| Optimization | SciPy MILP |
| Anomaly Detection | Isolation Forest |
| Database | PostgreSQL / Supabase |
| Development Storage | SQLite fallback in development |
| AI Integration | Google Gemini API |
| Deployment | Vercel + Render |

---

## 10. System Architecture

```mermaid
flowchart TB
    U["User / Campaign Manager"]
    FE["Next.js Frontend"]
    API["FastAPI Backend"]

    subgraph Intelligence["Intelligence Layer"]
        T["Trend Scout"]
        I["Influencer Intel"]
        A["Campaign Auditor"]
        ML["XGBoost + CQR"]
        OPT["MILP Optimizer"]
    end

    DB[("Supabase PostgreSQL")]
    EXT["Gemini API - Optional"]

    U --> FE
    FE --> API
    API --> T
    API --> I
    API --> A
    I --> ML
    T --> OPT
    ML --> OPT
    A --> OPT
    API <--> DB
    API <--> EXT
    OPT --> API
    API --> FE
```

### Deployment

| Component | Hosting |
|---|---|
| Frontend | Vercel |
| Backend | Render |
| Database | Supabase |

---

## 11. Dataset & Responsible Use

The project uses public and benchmark data for research and development.

### Dataset Sources

- Public CC0 YouTube records.
- Dexfluence creator benchmarks under CC-BY-4.0.

### Dataset Overview

| Attribute | Reported Value |
|---|---:|
| Public post records | 27,823 |
| Anonymized creators | 5,073 |
| Matched benchmark creators | 613 |
| Calibrated follower proxies | 4,460 |

### Important Data Limitations

CREATORIQ AI distinguishes between measured data and estimated proxies.

- Creator follower counts and pricing may use calibrated or simulated proxies.
- Audience age ranges are proxy estimates and are not verified demographic data.
- Historical post performance does not guarantee future performance.
- Creators with limited historical evidence require additional caution.
- AI predictions should support, not replace, human judgment.

The platform does not claim access to verified private creator analytics or actual audience demographics.

---

## 12. Security & Configuration

The application uses environment-based configuration for deployment and integrations.

Never commit API keys, database passwords, or secret credentials to the repository.

### Backend Environment Variables

```env
APP_ENV=production
BACKEND_HOST=0.0.0.0
BACKEND_PORT=8000
CORS_ORIGINS=https://your-frontend-domain.vercel.app

DATABASE_URL=your_postgresql_connection_string
SQLITE_PATH=creatoriq.db

SUPABASE_URL=your_supabase_project_url
SUPABASE_PUBLISHABLE_KEY=your_publishable_key
SUPABASE_SECRET_KEY=your_server_secret_key

GEMINI_API_KEY=your_gemini_api_key
GEMINI_MODEL=gemini-helium
```

### Frontend Environment Variables

```env
NEXT_PUBLIC_API_BASE_URL=https://your-backend-domain.onrender.com

NEXT_PUBLIC_SUPABASE_URL=your_supabase_project_url
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your_publishable_key
```

Only configure the Supabase frontend variables if the corresponding frontend integration is enabled.

---

## 13. Local Development Setup

### Prerequisites

- Node.js and npm.
- Python.
- Git.
- Supabase project for production database usage.

### Clone the Repository

```bash
git clone YOUR_GITHUB_REPOSITORY_URL
cd n1
```

### Backend Setup

```powershell
cd backend

python -m venv .venv
.\.venv\Scripts\Activate.ps1

pip install -r requirements.txt
```

From the repository root, run:

```powershell
python -m uvicorn backend.app.main:app --reload --host 0.0.0.0 --port 8000
```

Backend API:

```text
http://localhost:8000
```

API Documentation:

```text
http://localhost:8000/docs
```

### Frontend Setup

Open a second terminal:

```powershell
cd frontend
npm install
npm run dev
```

Frontend:

```text
http://localhost:3000
```

Run the frontend and backend simultaneously during local development.

---

## 14. Application Navigation

The complete application is organized into four primary sections.

```text
CREATORIQ AI
│
├── Home
│
├── Workspace
│   ├── Dashboard
│   ├── Campaign Workspace
│   ├── Creator Recommendations
│   └── Budget Optimizer
│
├── Intelligence
│   ├── Creator Intelligence
│   ├── Trend Intelligence
│   └── Campaign Audit
│
├── Reporting
│   ├── Prediction Evaluation
│   ├── Reports & Exports
│   └── Campaign History
│
└── Preferences
    └── Settings
```

---

## 15. Project Highlights

- Three specialized campaign intelligence agents.
- XGBoost-based creator performance prediction.
- Conformalized prediction interval calibration.
- Chronological machine learning validation.
- Holt's damped trend forecasting.
- Isolation Forest-based anomaly detection.
- MILP-based campaign budget optimization.
- Creator diversification and concentration controls.
- Risk-aware campaign auditing.
- Historical baseline portfolio comparisons.
- Manager-in-the-loop campaign planning.
- Centralized reporting and campaign history.

---

## 16. Live Application

| Resource | Link |
|---|---|
| Live Frontend | YOUR_VERCEL_URL |
| Backend API | https://creatoriq-ai-vsuy.onrender.com |
| API Documentation | https://creatoriq-ai-vsuy.onrender.com/docs |
| GitHub Repository | YOUR_GITHUB_REPOSITORY_URL |

---

## 17. Future Roadmap

Potential future enhancements include:

- More creator platform integrations.
- Real-time creator analytics ingestion.
- Improved audience authenticity analysis.
- Advanced campaign attribution.
- Multi-platform campaign planning.
- Automated campaign monitoring.
- Enhanced portfolio-level performance evaluation.
- Deeper manager feedback and revision workflows.

These are future development directions, not claims of currently implemented features.

---

## 18. The Team & Innovation

CREATORIQ AI was developed as an AI-driven solution to make creator marketing more intelligent, explainable, and measurable.

The project combines applied machine learning, multi-agent intelligence, predictive analytics, risk assessment, and mathematical optimization into a single campaign planning experience.

**We believe the future of creator marketing is not about choosing the most popular creators. It is about choosing the right creators, for the right campaign, with the right allocation.**

<p align="center">

### CREATORIQ AI

**Think Beyond Followers. Optimize Every Campaign.**

</p>

---

<p align="center">
  Built with innovation, data, and intelligent decision-making.
</p>