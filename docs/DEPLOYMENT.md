# Deployment Guide — CREATORIQ AI

## 1. Local Full-Stack Execution

### Backend (FastAPI + ML Artifacts)
```powershell
.\.venv\Scripts\python.exe data\fetch_and_clean.py
.\.venv\Scripts\python.exe ml\train_influencer_intel.py
.\.venv\Scripts\python.exe ml\train_auditor.py
.\.venv\Scripts\python.exe ml\evaluate_encode_checks.py
.\.venv\Scripts\uvicorn.exe backend.app.main:app --host 127.0.0.1 --port 8000
```

### Frontend (Next.js)
```powershell
cd frontend
npm install
npm run dev
```
Open `http://127.0.0.1:3000`.

## 2. Production Hosting (Vercel + Render + Supabase)

1. **Supabase / PostgreSQL:**
   - Create a dedicated Supabase project and apply `supabase/migrations/001_initial_schema.sql` via `supabase db push` or SQL Editor.
   - Set `DATABASE_URL` in Render environment variables. (If omitted, the backend persists cleanly to local SQLite `creatoriq.db`.)
2. **Backend (Render):**
   - Connect the GitHub repository to Render using `render.yaml`.
   - Ensure `data/processed/*` and `ml/artifacts/*` are present in the repository (small compressed parquet + joblib artifacts) or built during image creation.
   - Configure `CORS_ORIGINS` (your Vercel domain) and optional `GEMINI_API_KEY`.
3. **Frontend (Vercel):**
   - Set Vercel Root Directory to `frontend`.
   - Set environment variable `NEXT_PUBLIC_API_BASE_URL` to your deployed Render URL (e.g., `https://creatoriq-ai-backend.onrender.com`).
   - Deploy cleanly (`vercel.json` included).
