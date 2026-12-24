# Deployment Guide — CREATORIQ AI

## 1. Environment Variables Reference

Copy `.env.example` to `.env` for local runs or configure these values in Render / Vercel / Docker. Never commit `.env` or secret credentials to Git.

| Variable | Where | Required | Description |
|---|---|---|---|
| `APP_ENV` | Backend | Yes in prod (`production`) | `development` allows local SQLite fallback when `DATABASE_URL` is empty; `production` enforces `DATABASE_URL` and strict non-wildcard `CORS_ORIGINS`. |
| `PYTHON_VERSION` | Render / Docker | Yes (`3.14.6`) | Matches serialized Scikit-learn (`1.10.0`) / XGBoost (`3.5.0`) / Joblib (`1.6.0`) artifacts in `ml/artifacts/`. |
| `DATABASE_URL` | Backend | Required in prod | Supabase PostgreSQL connection URI (`postgresql://postgres.<ref>:<password>@aws-0-<region>.pooler.supabase.com:5432/postgres?sslmode=require`). |
| `SQLITE_PATH` | Backend | Local dev only | SQLite database file path (default `creatoriq.db`). Ignored when `DATABASE_URL` is set; forbidden in `production`. |
| `CORS_ORIGINS` | Backend | Required in prod | Comma-separated trusted origin URLs (e.g. `https://creatoriq-ai.vercel.app`). Wildcards (`*`) are rejected in production. |
| `SUPABASE_URL` | Backend | Optional / future auth | Your Supabase project HTTPS URL (`https://<project-ref>.supabase.co`). |
| `SUPABASE_PUBLISHABLE_KEY` | Backend/Client | Optional / future auth | Public publishable key (`sb_publishable_...`) for future client RLS flows. |
| `SUPABASE_SECRET_KEY` | Backend | Optional / future server ops | Server-only key — never expose in frontend (`NEXT_PUBLIC_*`) or logs. |
| `GEMINI_API_KEY` | Backend | Optional | Server-level Gemini key for `google-genai >= 3.8.0`. Users can also supply a session-only key via `X-Gemini-Api-Key` header. |
| `GEMINI_MODEL` | Backend | Optional | Default `gemini-helium` (`gemini-helium`, `gemini-4-neon`, `gemini-4-carbon`). |
| `NEXT_PUBLIC_API_BASE_URL` | Frontend | Yes | FastAPI backend URL (e.g. `http://127.0.0.1:8000` locally or Render URL in production). |

---

## 2. Supabase PostgreSQL Setup (Required for Production)

1. Open **Supabase Dashboard -> SQL Editor -> New Query**.
2. Paste the full contents of [`supabase_schema.sql`](../supabase_schema.sql) and click **Run** (also kept synced in `supabase/migrations/001_initial_schema.sql` and `002_schema_alignment.sql`).
   - Creates `public.creators`, `public.campaigns`, `public.campaign_revisions`, `public.app_settings`, and `public.model_evaluations` with primary keys, foreign keys (`ON DELETE CASCADE`), indexes, `updated_at` triggers, and RLS policies.
3. In **Supabase Dashboard -> Project Settings -> Database -> Connection String**, copy your **Session Pooler** (or Transaction Pooler) URI and set `DATABASE_URL` in `.env` (local) and Render Environment Variables (prod).
   - Note: `db.py` automatically defaults `sslmode="require"` on `.supabase.*` hosts and sets `prepare_threshold=None` for Supavisor/pgbouncer pooler compatibility.
4. Run the verification check locally to validate PostgreSQL connectivity, seed the 5,073 anonymized creators & ML evaluation snapshot, and verify campaign/revision/settings/delete persistence:
   ```powershell
   .\.venv\Scripts\python.exe -m backend.app.verify_supabase_db
   ```
   - **Important:** When `DATABASE_URL` is set (or `APP_ENV=production`), CREATORIQ AI **never** falls back silently to SQLite; unreachable PostgreSQL connections raise an explicit `DatabaseError` (HTTP `503` or startup exit).

---

## 3. Local Full-Stack & Docker Execution

### Local Backend & Frontend
```powershell
.\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
.\.venv\Scripts\uvicorn.exe backend.app.main:app --host 127.0.0.1 --port 8000
```
```powershell
cd frontend
npm install
npm run dev
```
Open `http://127.0.0.1:3000`.

### Docker Backend Build & Run
Run from the repository root `.` so `.dockerignore`, `data/processed/`, `ml/`, and `backend/` are packaged properly:
```powershell
docker build -f backend/Dockerfile -t creatoriq-backend:local .
docker run --rm -p 8000:8000 --env-file .env creatoriq-backend:local
```

---

## 4. Production Hosting (Render + Vercel + Supabase)

1. **Backend (Render via `render.yaml`):**
   - Connect the GitHub repository to Render (`render.yaml` uses `rootDir: .` and `PYTHON_VERSION: "3.14.6"`).
   - Set `APP_ENV=production`, `DATABASE_URL=<Supabase Postgres URI>`, `CORS_ORIGINS=https://<your-vercel-domain>`, and optional `GEMINI_API_KEY`.
   - Render verifies readiness at `GET /api/health` (includes live `SELECT 1` DB check).
2. **Frontend (Vercel via `frontend/vercel.json`):**
   - In Vercel Project Settings -> General, set **Root Directory** to **`frontend`**.
   - Vercel automatically applies `frontend/vercel.json` (`framework: "nextjs"`, `npm ci`, `npm run build`, `.next`).
   - Set `NEXT_PUBLIC_API_BASE_URL` to your Render backend HTTPS URL (`https://<service>.onrender.com`).
3. **Security Reminder:**
   - Current endpoints do not yet enforce end-user JWT authentication (`Not implemented`); treat the deployed backend workspace as single-tenant until Supabase Auth verification is wired in FastAPI.
