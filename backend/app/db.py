"""
Persistence layer supporting local SQLite for local development and PostgreSQL/Supabase
when DATABASE_URL is configured.
Maintains strict schema parity with supabase/migrations/001_initial_schema.sql across all
5 tables (creators, campaigns, campaign_revisions, app_settings, model_evaluations),
persists campaign revisions & non-secret settings, and never silently falls back to SQLite
when PostgreSQL is configured but unreachable.
"""

from __future__ import annotations

import json
import logging
import sqlite3
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Optional

from backend.app.config import SUPPORTED_GEMINI_MODELS, settings

logger = logging.getLogger("creatoriq.db")


class DatabaseError(RuntimeError):
    """Explicit persistence failure surfaced cleanly without leaking DSN credentials."""


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _parse_json_value(value: Any) -> Any:
    if isinstance(value, (dict, list)):
        return value
    if isinstance(value, (bytes, bytearray)):
        value = value.decode("utf-8")
    if isinstance(value, str):
        return json.loads(value)
    raise DatabaseError("Corrupted JSON payload encountered in database record.")


class CampaignRepository:
    def __init__(self, db_path: str | None = None, database_url: str | None = None) -> None:
        self.db_path = db_path or settings.sqlite_path
        resolved_url = settings.database_url if database_url is None else database_url
        self.database_url = resolved_url.strip()
        if not self.database_url and database_url is None and settings.app_env.strip().lower() == "production":
            raise DatabaseError(
                "DATABASE_URL is required when APP_ENV=production; SQLite fallback is disabled in production."
            )
        self.backend_kind = "postgresql" if self.database_url else "sqlite"

        if self.backend_kind == "sqlite":
            Path(self.db_path).parent.mkdir(parents=True, exist_ok=True)
            self._init_sqlite()
        else:
            self._init_postgres()

    def _connect_sqlite(self) -> sqlite3.Connection:
        conn = sqlite3.connect(self.db_path, timeout=10.0)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys = ON;")
        return conn

    def _connect_postgres(self):
        try:
            import psycopg
        except ImportError as exc:
            raise DatabaseError("PostgreSQL configured via DATABASE_URL, but psycopg driver is not installed.") from exc

        try:
            connect_kwargs: dict[str, Any] = {"connect_timeout": 5, "prepare_threshold": None}
            if ".supabase." in self.database_url and "sslmode=" not in self.database_url.lower():
                connect_kwargs["sslmode"] = "require"
            return psycopg.connect(self.database_url, **connect_kwargs)
        except Exception as exc:
            logger.error("PostgreSQL connection error (%s)", type(exc).__name__)
            raise DatabaseError(
                f"PostgreSQL connection failed ({type(exc).__name__}). Verify DATABASE_URL reachability and credentials."
            ) from exc

    def _init_sqlite(self) -> None:
        try:
            default_model = (
                settings.gemini_model if settings.gemini_model in SUPPORTED_GEMINI_MODELS else "gemini-helium"
            )
            default_risk = (
                settings.default_risk_tolerance
                if settings.default_risk_tolerance in ("strict", "moderate", "permissive")
                else "moderate"
            )
            now = _now_iso()
            with self._connect_sqlite() as conn:
                conn.executescript(
                    """
                    CREATE TABLE IF NOT EXISTS creators (
                        creator_id TEXT PRIMARY KEY,
                        platform TEXT NOT NULL DEFAULT 'youtube',
                        display_label TEXT NOT NULL,
                        primary_category TEXT NOT NULL,
                        primary_niche TEXT NOT NULL,
                        region TEXT NOT NULL DEFAULT 'IN',
                        tier TEXT NOT NULL,
                        post_count INTEGER NOT NULL DEFAULT 0,
                        estimated_followers INTEGER NOT NULL,
                        follower_source TEXT NOT NULL,
                        median_views INTEGER NOT NULL,
                        mean_views INTEGER NOT NULL,
                        median_eng_rate REAL NOT NULL,
                        mean_eng_rate REAL NOT NULL DEFAULT 0,
                        views_cv REAL NOT NULL DEFAULT 0,
                        max_to_median_ratio REAL NOT NULL DEFAULT 1,
                        estimated_cost_inr INTEGER NOT NULL,
                        cost_basis_note TEXT NOT NULL,
                        predicted_views_median INTEGER NOT NULL DEFAULT 0,
                        predicted_views_low80 INTEGER NOT NULL DEFAULT 0,
                        predicted_views_high80 INTEGER NOT NULL DEFAULT 0,
                        predicted_engagements_median INTEGER NOT NULL DEFAULT 0,
                        predicted_engagement_rate_pct REAL NOT NULL DEFAULT 0,
                        auditor_risk_label TEXT NOT NULL DEFAULT 'LOW_RISK',
                        auditor_anomaly_score REAL NOT NULL DEFAULT 0,
                        auditor_consistency_score INTEGER NOT NULL DEFAULT 50,
                        auditor_risk_signals TEXT NOT NULL DEFAULT '[]',
                        topic_keywords TEXT NOT NULL DEFAULT '[]',
                        updated_at TEXT NOT NULL
                    );
                    CREATE TABLE IF NOT EXISTS campaigns (
                        id TEXT PRIMARY KEY,
                        title TEXT NOT NULL,
                        objective_text TEXT NOT NULL,
                        objective_type TEXT NOT NULL,
                        target_audience TEXT NOT NULL,
                        extracted_topics TEXT NOT NULL DEFAULT '[]',
                        budget_inr INTEGER NOT NULL,
                        allocated_inr INTEGER NOT NULL,
                        status TEXT NOT NULL DEFAULT 'draft',
                        llm_mode TEXT NOT NULL,
                        revision_number INTEGER NOT NULL DEFAULT 1,
                        approved_by TEXT,
                        approval_note TEXT,
                        plan_payload TEXT NOT NULL,
                        created_at TEXT NOT NULL,
                        updated_at TEXT NOT NULL
                    );
                    CREATE TABLE IF NOT EXISTS campaign_revisions (
                        id TEXT PRIMARY KEY,
                        campaign_id TEXT NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
                        revision_number INTEGER NOT NULL,
                        manager_instruction TEXT NOT NULL DEFAULT '',
                        previous_budget_inr INTEGER NOT NULL,
                        new_budget_inr INTEGER NOT NULL,
                        change_summary TEXT NOT NULL,
                        plan_payload TEXT NOT NULL,
                        created_at TEXT NOT NULL
                    );
                    CREATE TABLE IF NOT EXISTS app_settings (
                        id TEXT PRIMARY KEY,
                        gemini_model TEXT NOT NULL,
                        default_max_creator_share_pct REAL NOT NULL,
                        default_risk_tolerance TEXT NOT NULL,
                        updated_at TEXT NOT NULL
                    );
                    CREATE TABLE IF NOT EXISTS model_evaluations (
                        id TEXT PRIMARY KEY,
                        model_name TEXT NOT NULL,
                        dataset_manifest TEXT NOT NULL,
                        metrics_payload TEXT NOT NULL,
                        created_at TEXT NOT NULL
                    );
                    CREATE INDEX IF NOT EXISTS idx_sqlite_campaigns_updated_at ON campaigns (updated_at DESC);
                    CREATE INDEX IF NOT EXISTS idx_sqlite_revisions_campaign ON campaign_revisions (campaign_id, revision_number DESC);
                    """
                )
                # Transparently upgrade legacy local creatoriq.db columns if present
                camp_cols = {row["name"] for row in conn.execute("PRAGMA table_info(campaigns)").fetchall()}
                if "plan_json" in camp_cols and "plan_payload" not in camp_cols:
                    conn.execute("ALTER TABLE campaigns RENAME COLUMN plan_json TO plan_payload;")
                if "extracted_topics" not in camp_cols:
                    conn.execute("ALTER TABLE campaigns ADD COLUMN extracted_topics TEXT NOT NULL DEFAULT '[]';")

                rev_cols = {row["name"] for row in conn.execute("PRAGMA table_info(campaign_revisions)").fetchall()}
                if "change_summary_json" in rev_cols and "change_summary" not in rev_cols:
                    conn.execute("ALTER TABLE campaign_revisions RENAME COLUMN change_summary_json TO change_summary;")
                if "plan_json" in rev_cols and "plan_payload" not in rev_cols:
                    conn.execute("ALTER TABLE campaign_revisions RENAME COLUMN plan_json TO plan_payload;")
                if "manager_instruction" not in rev_cols:
                    conn.execute("ALTER TABLE campaign_revisions ADD COLUMN manager_instruction TEXT NOT NULL DEFAULT '';")

                conn.execute(
                    """
                    INSERT OR IGNORE INTO app_settings (id, gemini_model, default_max_creator_share_pct, default_risk_tolerance, updated_at)
                    VALUES ('default', ?, ?, ?, ?)
                    """,
                    (default_model, float(settings.default_max_creator_share_pct), default_risk, now),
                )
        except sqlite3.Error as exc:
            logger.exception("SQLite initialization failed (%s)", type(exc).__name__)
            raise DatabaseError(f"SQLite initialization failed ({type(exc).__name__}).") from exc

    def _init_postgres(self) -> None:
        default_model = (
            settings.gemini_model if settings.gemini_model in SUPPORTED_GEMINI_MODELS else "gemini-helium"
        )
        default_risk = (
            settings.default_risk_tolerance
            if settings.default_risk_tolerance in ("strict", "moderate", "permissive")
            else "moderate"
        )
        with self._connect_postgres() as conn:
            try:
                with conn.cursor() as cur:
                    cur.execute(
                        """
                        CREATE TABLE IF NOT EXISTS public.creators (
                            creator_id TEXT PRIMARY KEY,
                            platform TEXT NOT NULL DEFAULT 'youtube',
                            display_label TEXT NOT NULL DEFAULT '',
                            primary_category TEXT NOT NULL,
                            primary_niche TEXT NOT NULL DEFAULT 'General',
                            region TEXT NOT NULL DEFAULT 'IN',
                            tier TEXT NOT NULL,
                            post_count INTEGER NOT NULL DEFAULT 0,
                            estimated_followers BIGINT NOT NULL,
                            follower_source TEXT NOT NULL,
                            median_views BIGINT NOT NULL,
                            mean_views BIGINT NOT NULL,
                            median_eng_rate DOUBLE PRECISION NOT NULL,
                            mean_eng_rate DOUBLE PRECISION NOT NULL DEFAULT 0,
                            views_cv DOUBLE PRECISION NOT NULL DEFAULT 0,
                            max_to_median_ratio DOUBLE PRECISION NOT NULL DEFAULT 1,
                            estimated_cost_inr INTEGER NOT NULL,
                            cost_basis_note TEXT NOT NULL,
                            predicted_views_median BIGINT NOT NULL DEFAULT 0,
                            predicted_views_low80 BIGINT NOT NULL DEFAULT 0,
                            predicted_views_high80 BIGINT NOT NULL DEFAULT 0,
                            predicted_engagements_median BIGINT NOT NULL DEFAULT 0,
                            predicted_engagement_rate_pct DOUBLE PRECISION NOT NULL DEFAULT 0,
                            auditor_risk_label TEXT NOT NULL DEFAULT 'LOW_RISK',
                            auditor_anomaly_score DOUBLE PRECISION NOT NULL DEFAULT 0,
                            auditor_consistency_score INTEGER NOT NULL DEFAULT 50,
                            auditor_risk_signals JSONB NOT NULL DEFAULT '[]'::jsonb,
                            topic_keywords JSONB NOT NULL DEFAULT '[]'::jsonb,
                            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
                        );
                        ALTER TABLE public.creators ADD COLUMN IF NOT EXISTS display_label TEXT NOT NULL DEFAULT '';
                        ALTER TABLE public.creators ADD COLUMN IF NOT EXISTS primary_niche TEXT NOT NULL DEFAULT 'General';
                        ALTER TABLE public.creators ADD COLUMN IF NOT EXISTS mean_eng_rate DOUBLE PRECISION NOT NULL DEFAULT 0;
                        ALTER TABLE public.creators ADD COLUMN IF NOT EXISTS max_to_median_ratio DOUBLE PRECISION NOT NULL DEFAULT 1;
                        ALTER TABLE public.creators ADD COLUMN IF NOT EXISTS predicted_views_median BIGINT NOT NULL DEFAULT 0;
                        ALTER TABLE public.creators ADD COLUMN IF NOT EXISTS predicted_views_low80 BIGINT NOT NULL DEFAULT 0;
                        ALTER TABLE public.creators ADD COLUMN IF NOT EXISTS predicted_views_high80 BIGINT NOT NULL DEFAULT 0;
                        ALTER TABLE public.creators ADD COLUMN IF NOT EXISTS predicted_engagements_median BIGINT NOT NULL DEFAULT 0;
                        ALTER TABLE public.creators ADD COLUMN IF NOT EXISTS predicted_engagement_rate_pct DOUBLE PRECISION NOT NULL DEFAULT 0;
                        ALTER TABLE public.creators ADD COLUMN IF NOT EXISTS auditor_consistency_score INTEGER NOT NULL DEFAULT 50;
                        ALTER TABLE public.creators ADD COLUMN IF NOT EXISTS auditor_risk_signals JSONB NOT NULL DEFAULT '[]'::jsonb;
                        ALTER TABLE public.creators ADD COLUMN IF NOT EXISTS topic_keywords JSONB NOT NULL DEFAULT '[]'::jsonb;

                        CREATE TABLE IF NOT EXISTS public.campaigns (
                            id TEXT PRIMARY KEY,
                            user_id UUID,
                            title TEXT NOT NULL,
                            objective_text TEXT NOT NULL,
                            objective_type TEXT NOT NULL,
                            target_audience TEXT NOT NULL,
                            extracted_topics JSONB NOT NULL DEFAULT '[]'::jsonb,
                            budget_inr BIGINT NOT NULL CHECK (budget_inr > 0),
                            allocated_inr BIGINT NOT NULL CHECK (allocated_inr >= 0),
                            status TEXT NOT NULL DEFAULT 'draft',
                            llm_mode TEXT NOT NULL,
                            revision_number INTEGER NOT NULL DEFAULT 1,
                            approved_by TEXT,
                            approval_note TEXT,
                            plan_payload JSONB NOT NULL,
                            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
                        );
                        ALTER TABLE public.campaigns ADD COLUMN IF NOT EXISTS extracted_topics JSONB NOT NULL DEFAULT '[]'::jsonb;
                        ALTER TABLE public.campaigns ADD COLUMN IF NOT EXISTS revision_number INTEGER NOT NULL DEFAULT 1;
                        ALTER TABLE public.campaigns ADD COLUMN IF NOT EXISTS approved_by TEXT;
                        ALTER TABLE public.campaigns ADD COLUMN IF NOT EXISTS approval_note TEXT;

                        CREATE TABLE IF NOT EXISTS public.campaign_revisions (
                            id TEXT PRIMARY KEY,
                            campaign_id TEXT NOT NULL REFERENCES public.campaigns(id) ON DELETE CASCADE,
                            revision_number INTEGER NOT NULL,
                            manager_instruction TEXT NOT NULL DEFAULT '',
                            previous_budget_inr BIGINT NOT NULL,
                            new_budget_inr BIGINT NOT NULL,
                            change_summary JSONB NOT NULL,
                            plan_payload JSONB NOT NULL,
                            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
                        );
                        ALTER TABLE public.campaign_revisions ADD COLUMN IF NOT EXISTS manager_instruction TEXT NOT NULL DEFAULT '';

                        CREATE TABLE IF NOT EXISTS public.app_settings (
                            id TEXT PRIMARY KEY DEFAULT 'default',
                            user_id UUID,
                            gemini_model TEXT NOT NULL DEFAULT 'gemini-helium',
                            default_max_creator_share_pct DOUBLE PRECISION NOT NULL DEFAULT 35.0,
                            default_risk_tolerance TEXT NOT NULL DEFAULT 'moderate',
                            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
                        );

                        CREATE TABLE IF NOT EXISTS public.model_evaluations (
                            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                            model_name TEXT NOT NULL,
                            dataset_manifest JSONB NOT NULL,
                            metrics_payload JSONB NOT NULL,
                            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
                        );

                        CREATE INDEX IF NOT EXISTS idx_creators_niche_region ON public.creators (primary_niche, region);
                        CREATE INDEX IF NOT EXISTS idx_campaigns_updated_at ON public.campaigns (updated_at DESC);
                        CREATE INDEX IF NOT EXISTS idx_campaign_revisions_campaign ON public.campaign_revisions (campaign_id, revision_number DESC);
                        """
                    )
                    cur.execute(
                        """
                        INSERT INTO public.app_settings (id, gemini_model, default_max_creator_share_pct, default_risk_tolerance)
                        VALUES ('default', %s, %s, %s)
                        ON CONFLICT (id) DO NOTHING;
                        """,
                        (default_model, float(settings.default_max_creator_share_pct), default_risk),
                    )
                    cur.execute(
                        """
                        SELECT data_type FROM information_schema.columns
                        WHERE table_schema = 'public' AND table_name = 'campaigns' AND column_name = 'id';
                        """
                    )
                    id_row = cur.fetchone()
                    if id_row and id_row[0] == "uuid":
                        raise DatabaseError(
                            "Incompatible public.campaigns.id column type 'uuid'; apply supabase/migrations/002_schema_alignment.sql."
                        )
                conn.commit()
            except DatabaseError:
                raise
            except Exception as exc:
                logger.error("PostgreSQL schema initialization failed (%s)", type(exc).__name__)
                raise DatabaseError(
                    f"PostgreSQL schema initialization failed ({type(exc).__name__}). Verify migrations and DB privileges."
                ) from exc

    def ping(self) -> bool:
        if self.backend_kind == "sqlite":
            try:
                with self._connect_sqlite() as conn:
                    conn.execute("SELECT 1;").fetchone()
                return True
            except sqlite3.Error as exc:
                logger.exception("SQLite health ping failed (%s)", type(exc).__name__)
                raise DatabaseError(f"SQLite health check failed ({type(exc).__name__}).") from exc

        with self._connect_postgres() as conn:
            try:
                with conn.cursor() as cur:
                    cur.execute("SELECT 1;")
                    cur.fetchone()
                return True
            except Exception as exc:
                logger.error("PostgreSQL health ping failed (%s)", type(exc).__name__)
                raise DatabaseError(f"PostgreSQL health check failed ({type(exc).__name__}).") from exc

    def count_creators(self) -> int:
        if self.backend_kind == "sqlite":
            try:
                with self._connect_sqlite() as conn:
                    row = conn.execute("SELECT COUNT(*) FROM creators").fetchone()
                    return int(row[0]) if row else 0
            except sqlite3.Error as exc:
                raise DatabaseError(f"SQLite count_creators failed ({type(exc).__name__}).") from exc

        with self._connect_postgres() as conn:
            try:
                with conn.cursor() as cur:
                    cur.execute("SELECT COUNT(*) FROM public.creators;")
                    row = cur.fetchone()
                    return int(row[0]) if row else 0
            except Exception as exc:
                logger.error("PostgreSQL count_creators failed (%s)", type(exc).__name__)
                raise DatabaseError(f"PostgreSQL count_creators failed ({type(exc).__name__}).") from exc

    def upsert_creators(self, rows: list[dict[str, Any]]) -> int:
        if not rows:
            return 0
        now = _now_iso()
        params = []
        for r in rows:
            signals = r.get("auditor_risk_signals", "[]")
            signals_json = signals if isinstance(signals, str) else json.dumps(signals)
            kws = r.get("topic_keywords", "[]")
            kws_json = kws if isinstance(kws, str) else json.dumps(kws)
            params.append(
                (
                    str(r["creator_id"]),
                    "youtube",
                    str(r.get("display_label", "")),
                    str(r["primary_category"]),
                    str(r["primary_niche"]),
                    str(r.get("region", "IN")),
                    str(r["tier"]),
                    int(r.get("post_count", 0)),
                    int(r.get("estimated_followers", 0)),
                    str(r.get("follower_source", "view_calibrated_proxy")),
                    int(r.get("median_views", 0)),
                    int(r.get("mean_views", 0)),
                    float(r.get("median_eng_rate", 0.0)),
                    float(r.get("mean_eng_rate", 0.0)),
                    float(r.get("views_cv", 0.0)),
                    float(r.get("max_to_median_ratio", 1.0)),
                    int(r.get("estimated_cost_inr", 0)),
                    str(r.get("cost_basis_note", "")),
                    int(r.get("pred_views_median", r.get("predicted_views_median", 0))),
                    int(r.get("pred_views_low80", r.get("predicted_views_low80", 0))),
                    int(r.get("pred_views_high80", r.get("predicted_views_high80", 0))),
                    int(r.get("pred_eng_median", r.get("predicted_engagements_median", 0))),
                    float(r.get("pred_eng_rate_pct", r.get("predicted_engagement_rate_pct", 0.0))),
                    str(r.get("auditor_risk_label", "LOW_RISK")),
                    float(r.get("auditor_anomaly_score", 0.0)),
                    int(r.get("consistency_score", r.get("auditor_consistency_score", 50))),
                    signals_json,
                    kws_json,
                    now,
                )
            )

        if self.backend_kind == "sqlite":
            try:
                with self._connect_sqlite() as conn:
                    conn.executemany(
                        """
                        INSERT INTO creators (
                            creator_id, platform, display_label, primary_category, primary_niche,
                            region, tier, post_count, estimated_followers, follower_source,
                            median_views, mean_views, median_eng_rate, mean_eng_rate, views_cv,
                            max_to_median_ratio, estimated_cost_inr, cost_basis_note,
                            predicted_views_median, predicted_views_low80, predicted_views_high80,
                            predicted_engagements_median, predicted_engagement_rate_pct,
                            auditor_risk_label, auditor_anomaly_score, auditor_consistency_score,
                            auditor_risk_signals, topic_keywords, updated_at
                        )
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                        ON CONFLICT(creator_id) DO UPDATE SET
                            display_label=excluded.display_label,
                            primary_niche=excluded.primary_niche,
                            estimated_followers=excluded.estimated_followers,
                            estimated_cost_inr=excluded.estimated_cost_inr,
                            predicted_views_median=excluded.predicted_views_median,
                            predicted_views_low80=excluded.predicted_views_low80,
                            predicted_views_high80=excluded.predicted_views_high80,
                            predicted_engagements_median=excluded.predicted_engagements_median,
                            predicted_engagement_rate_pct=excluded.predicted_engagement_rate_pct,
                            auditor_risk_label=excluded.auditor_risk_label,
                            auditor_anomaly_score=excluded.auditor_anomaly_score,
                            auditor_consistency_score=excluded.auditor_consistency_score,
                            auditor_risk_signals=excluded.auditor_risk_signals,
                            topic_keywords=excluded.topic_keywords,
                            updated_at=excluded.updated_at
                        """,
                        params,
                    )
                return len(params)
            except sqlite3.Error as exc:
                logger.exception("SQLite upsert_creators failed (%s)", type(exc).__name__)
                raise DatabaseError(f"Failed to upsert creators ({type(exc).__name__}).") from exc

        with self._connect_postgres() as conn:
            try:
                with conn.cursor() as cur:
                    cur.executemany(
                        """
                        INSERT INTO public.creators (
                            creator_id, platform, display_label, primary_category, primary_niche,
                            region, tier, post_count, estimated_followers, follower_source,
                            median_views, mean_views, median_eng_rate, mean_eng_rate, views_cv,
                            max_to_median_ratio, estimated_cost_inr, cost_basis_note,
                            predicted_views_median, predicted_views_low80, predicted_views_high80,
                            predicted_engagements_median, predicted_engagement_rate_pct,
                            auditor_risk_label, auditor_anomaly_score, auditor_consistency_score,
                            auditor_risk_signals, topic_keywords, updated_at
                        )
                        VALUES (
                            %s, %s, %s, %s, %s, %s, %s, %s, %s, %s,
                            %s, %s, %s, %s, %s, %s, %s, %s, %s, %s,
                            %s, %s, %s, %s, %s, %s, %s::jsonb, %s::jsonb, %s
                        )
                        ON CONFLICT(creator_id) DO UPDATE SET
                            display_label=EXCLUDED.display_label,
                            primary_niche=EXCLUDED.primary_niche,
                            estimated_followers=EXCLUDED.estimated_followers,
                            estimated_cost_inr=EXCLUDED.estimated_cost_inr,
                            predicted_views_median=EXCLUDED.predicted_views_median,
                            predicted_views_low80=EXCLUDED.predicted_views_low80,
                            predicted_views_high80=EXCLUDED.predicted_views_high80,
                            predicted_engagements_median=EXCLUDED.predicted_engagements_median,
                            predicted_engagement_rate_pct=EXCLUDED.predicted_engagement_rate_pct,
                            auditor_risk_label=EXCLUDED.auditor_risk_label,
                            auditor_anomaly_score=EXCLUDED.auditor_anomaly_score,
                            auditor_consistency_score=EXCLUDED.auditor_consistency_score,
                            auditor_risk_signals=EXCLUDED.auditor_risk_signals,
                            topic_keywords=EXCLUDED.topic_keywords,
                            updated_at=EXCLUDED.updated_at
                        """,
                        params,
                    )
                conn.commit()
                return len(params)
            except Exception as exc:
                logger.error("PostgreSQL upsert_creators failed (%s)", type(exc).__name__)
                raise DatabaseError(f"Failed to upsert creators in PostgreSQL ({type(exc).__name__}).") from exc

    def record_model_evaluation(self, model_name: str, dataset_manifest: dict[str, Any], metrics_payload: dict[str, Any]) -> None:
        manifest_str = json.dumps(dataset_manifest)
        metrics_str = json.dumps(metrics_payload)
        if self.backend_kind == "sqlite":
            try:
                with self._connect_sqlite() as conn:
                    conn.execute(
                        """
                        INSERT INTO model_evaluations (id, model_name, dataset_manifest, metrics_payload, created_at)
                        VALUES (?, ?, ?, ?, ?)
                        """,
                        (str(uuid.uuid4()), model_name, manifest_str, metrics_str, _now_iso()),
                    )
                return
            except sqlite3.Error as exc:
                raise DatabaseError(f"SQLite record_model_evaluation failed ({type(exc).__name__}).") from exc

        with self._connect_postgres() as conn:
            try:
                with conn.cursor() as cur:
                    cur.execute(
                        """
                        INSERT INTO public.model_evaluations (model_name, dataset_manifest, metrics_payload)
                        VALUES (%s, %s::jsonb, %s::jsonb)
                        """,
                        (model_name, manifest_str, metrics_str),
                    )
                conn.commit()
            except Exception as exc:
                logger.error("PostgreSQL record_model_evaluation failed (%s)", type(exc).__name__)
                raise DatabaseError(f"Failed to record model evaluation in PostgreSQL ({type(exc).__name__}).") from exc

    def get_settings(self) -> dict[str, Any]:
        if self.backend_kind == "sqlite":
            try:
                with self._connect_sqlite() as conn:
                    row = conn.execute(
                        "SELECT gemini_model, default_max_creator_share_pct, default_risk_tolerance FROM app_settings WHERE id = 'default'"
                    ).fetchone()
                    if not row:
                        return {
                            "gemini_model": "gemini-helium",
                            "default_max_creator_share_pct": 35.0,
                            "default_risk_tolerance": "moderate",
                        }
                    return {
                        "gemini_model": row["gemini_model"],
                        "default_max_creator_share_pct": float(row["default_max_creator_share_pct"]),
                        "default_risk_tolerance": row["default_risk_tolerance"],
                    }
            except sqlite3.Error as exc:
                logger.exception("SQLite get_settings failed (%s)", type(exc).__name__)
                raise DatabaseError(f"Failed to read settings ({type(exc).__name__}).") from exc

        with self._connect_postgres() as conn:
            try:
                with conn.cursor() as cur:
                    cur.execute(
                        "SELECT gemini_model, default_max_creator_share_pct, default_risk_tolerance FROM public.app_settings WHERE id = 'default';"
                    )
                    row = cur.fetchone()
                    if not row:
                        return {
                            "gemini_model": "gemini-helium",
                            "default_max_creator_share_pct": 35.0,
                            "default_risk_tolerance": "moderate",
                        }
                    return {
                        "gemini_model": str(row[0]),
                        "default_max_creator_share_pct": float(row[1]),
                        "default_risk_tolerance": str(row[2]),
                    }
            except Exception as exc:
                logger.error("PostgreSQL get_settings failed (%s)", type(exc).__name__)
                raise DatabaseError(f"Failed to read settings from PostgreSQL ({type(exc).__name__}).") from exc

    def update_settings(
        self,
        gemini_model: str | None = None,
        default_max_creator_share_pct: float | None = None,
        default_risk_tolerance: str | None = None,
    ) -> dict[str, Any]:
        current = self.get_settings()
        next_model = gemini_model if gemini_model is not None else current["gemini_model"]
        next_cap = float(default_max_creator_share_pct) if default_max_creator_share_pct is not None else float(current["default_max_creator_share_pct"])
        next_risk = default_risk_tolerance if default_risk_tolerance is not None else current["default_risk_tolerance"]
        now = _now_iso()

        if self.backend_kind == "sqlite":
            try:
                with self._connect_sqlite() as conn:
                    conn.execute(
                        """
                        INSERT INTO app_settings (id, gemini_model, default_max_creator_share_pct, default_risk_tolerance, updated_at)
                        VALUES ('default', ?, ?, ?, ?)
                        ON CONFLICT(id) DO UPDATE SET
                            gemini_model=excluded.gemini_model,
                            default_max_creator_share_pct=excluded.default_max_creator_share_pct,
                            default_risk_tolerance=excluded.default_risk_tolerance,
                            updated_at=excluded.updated_at
                        """,
                        (next_model, next_cap, next_risk, now),
                    )
            except sqlite3.Error as exc:
                logger.exception("SQLite update_settings failed (%s)", type(exc).__name__)
                raise DatabaseError(f"Failed to update settings ({type(exc).__name__}).") from exc
        else:
            with self._connect_postgres() as conn:
                try:
                    with conn.cursor() as cur:
                        cur.execute(
                            """
                            INSERT INTO public.app_settings (id, gemini_model, default_max_creator_share_pct, default_risk_tolerance, updated_at)
                            VALUES ('default', %s, %s, %s, %s)
                            ON CONFLICT(id) DO UPDATE SET
                                gemini_model=EXCLUDED.gemini_model,
                                default_max_creator_share_pct=EXCLUDED.default_max_creator_share_pct,
                                default_risk_tolerance=EXCLUDED.default_risk_tolerance,
                                updated_at=EXCLUDED.updated_at
                            """,
                            (next_model, next_cap, next_risk, now),
                        )
                    conn.commit()
                except Exception as exc:
                    logger.error("PostgreSQL update_settings failed (%s)", type(exc).__name__)
                    raise DatabaseError(f"Failed to update settings in PostgreSQL ({type(exc).__name__}).") from exc

        return {
            "gemini_model": next_model,
            "default_max_creator_share_pct": next_cap,
            "default_risk_tolerance": next_risk,
        }

    def save_campaign(self, plan: dict[str, Any], prompt_text: str) -> str:
        cid = plan.get("campaign_id") or f"CMP-{uuid.uuid4().hex[:8].upper()}"
        plan["campaign_id"] = cid
        now = _now_iso()
        constraints = plan["constraints"]
        title = constraints["campaign_title"]
        obj_type = constraints["objective_type"]
        audience = constraints["target_audience"]
        extracted_topics = json.dumps(constraints.get("relevant_niches", []))
        budget_inr = int(plan["total_budget_inr"])
        allocated_inr = int(plan["total_allocated_inr"])
        status = plan.get("status", "draft")
        llm_mode = constraints.get("llm_mode", "deterministic_fallback")
        rev = int(plan.get("revision_number", 1))
        plan_str = json.dumps(plan)

        if self.backend_kind == "sqlite":
            try:
                with self._connect_sqlite() as conn:
                    conn.execute(
                        """
                        INSERT INTO campaigns (
                            id, title, objective_text, objective_type, target_audience,
                            extracted_topics, budget_inr, allocated_inr, status, llm_mode,
                            revision_number, plan_payload, created_at, updated_at
                        )
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                        ON CONFLICT(id) DO UPDATE SET
                            title=excluded.title,
                            objective_text=excluded.objective_text,
                            objective_type=excluded.objective_type,
                            target_audience=excluded.target_audience,
                            extracted_topics=excluded.extracted_topics,
                            budget_inr=excluded.budget_inr,
                            allocated_inr=excluded.allocated_inr,
                            status=excluded.status,
                            llm_mode=excluded.llm_mode,
                            revision_number=excluded.revision_number,
                            approved_by=CASE WHEN excluded.status = 'approved' THEN campaigns.approved_by ELSE NULL END,
                            approval_note=CASE WHEN excluded.status = 'approved' THEN campaigns.approval_note ELSE NULL END,
                            plan_payload=excluded.plan_payload,
                            updated_at=excluded.updated_at
                        """,
                        (
                            cid,
                            title,
                            prompt_text,
                            obj_type,
                            audience,
                            extracted_topics,
                            budget_inr,
                            allocated_inr,
                            status,
                            llm_mode,
                            rev,
                            plan_str,
                            now,
                            now,
                        ),
                    )
            except sqlite3.Error as exc:
                logger.exception("SQLite save_campaign failed (%s)", type(exc).__name__)
                raise DatabaseError(f"Failed to save campaign ({type(exc).__name__}).") from exc
        else:
            with self._connect_postgres() as conn:
                try:
                    with conn.cursor() as cur:
                        cur.execute(
                            """
                            INSERT INTO public.campaigns (
                                id, title, objective_text, objective_type, target_audience,
                                extracted_topics, budget_inr, allocated_inr, status, llm_mode,
                                revision_number, plan_payload, created_at, updated_at
                            )
                            VALUES (%s, %s, %s, %s, %s, %s::jsonb, %s, %s, %s, %s, %s, %s::jsonb, %s, %s)
                            ON CONFLICT(id) DO UPDATE SET
                                title=EXCLUDED.title,
                                objective_text=EXCLUDED.objective_text,
                                objective_type=EXCLUDED.objective_type,
                                target_audience=EXCLUDED.target_audience,
                                extracted_topics=EXCLUDED.extracted_topics,
                                budget_inr=EXCLUDED.budget_inr,
                                allocated_inr=EXCLUDED.allocated_inr,
                                status=EXCLUDED.status,
                                llm_mode=EXCLUDED.llm_mode,
                                revision_number=EXCLUDED.revision_number,
                                approved_by=CASE WHEN EXCLUDED.status = 'approved' THEN public.campaigns.approved_by ELSE NULL END,
                                approval_note=CASE WHEN EXCLUDED.status = 'approved' THEN public.campaigns.approval_note ELSE NULL END,
                                plan_payload=EXCLUDED.plan_payload,
                                updated_at=EXCLUDED.updated_at
                            """,
                            (
                                cid,
                                title,
                                prompt_text,
                                obj_type,
                                audience,
                                extracted_topics,
                                budget_inr,
                                allocated_inr,
                                status,
                                llm_mode,
                                rev,
                                plan_str,
                                now,
                                now,
                            ),
                        )
                    conn.commit()
                except Exception as exc:
                    logger.error("PostgreSQL save_campaign failed (%s)", type(exc).__name__)
                    raise DatabaseError(f"Failed to save campaign in PostgreSQL ({type(exc).__name__}).") from exc
        return cid

    def add_revision(
        self,
        campaign_id: str,
        revision_number: int,
        prev_budget: int,
        new_budget: int,
        diff: dict[str, Any],
        plan: dict[str, Any],
        manager_instruction: str = "",
    ) -> str:
        rev_id = f"REV-{uuid.uuid4().hex[:8].upper()}"
        now = _now_iso()
        instr = (manager_instruction or "").strip()[:1000]
        diff_str = json.dumps(diff)
        plan_str = json.dumps(plan)

        if self.backend_kind == "sqlite":
            try:
                with self._connect_sqlite() as conn:
                    conn.execute(
                        """
                        INSERT INTO campaign_revisions (
                            id, campaign_id, revision_number, manager_instruction,
                            previous_budget_inr, new_budget_inr, change_summary, plan_payload, created_at
                        )
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                        """,
                        (rev_id, campaign_id, revision_number, instr, prev_budget, new_budget, diff_str, plan_str, now),
                    )
            except sqlite3.Error as exc:
                logger.exception("SQLite add_revision failed (%s)", type(exc).__name__)
                raise DatabaseError(f"Failed to record campaign revision ({type(exc).__name__}).") from exc
        else:
            with self._connect_postgres() as conn:
                try:
                    with conn.cursor() as cur:
                        cur.execute(
                            """
                            INSERT INTO public.campaign_revisions (
                                id, campaign_id, revision_number, manager_instruction,
                                previous_budget_inr, new_budget_inr, change_summary, plan_payload, created_at
                            )
                            VALUES (%s, %s, %s, %s, %s, %s, %s::jsonb, %s::jsonb, %s)
                            """,
                            (rev_id, campaign_id, revision_number, instr, prev_budget, new_budget, diff_str, plan_str, now),
                        )
                    conn.commit()
                except Exception as exc:
                    logger.error("PostgreSQL add_revision failed (%s)", type(exc).__name__)
                    raise DatabaseError(f"Failed to record campaign revision in PostgreSQL ({type(exc).__name__}).") from exc
        return rev_id

    def ensure_initial_revision(self, campaign_id: str, prompt_text: str, plan: dict[str, Any]) -> str:
        """Persist the immutable baseline v1 campaign snapshot cleanly if not yet recorded."""
        existing = self.get_campaign(campaign_id)
        if existing and existing.get("revisions"):
            for r in existing["revisions"]:
                if int(r.get("revision_number", 0)) == 1 and r.get("revision_id"):
                    return str(r["revision_id"])

        budget = int(plan.get("total_budget_inr", 0))
        alloc = int(plan.get("total_allocated_inr", 0))
        views_med = int(plan.get("expected_views_median", 0))
        eng_med = int(plan.get("expected_engagements_median", 0))
        allocs = [
            {
                "creator_id": c.get("creator_id", ""),
                "display_label": c.get("display_label", ""),
                "primary_niche": c.get("primary_niche", ""),
                "tier": c.get("tier", ""),
                "deliverables": int(c.get("deliverables", 1)),
                "allocated_inr": int(c.get("allocated_inr", 0)),
                "budget_share_pct": float(c.get("budget_share_pct", 0.0)),
                "predicted_views_median": int(c.get("predicted_views_median", 0)),
                "predicted_engagements_median": int(c.get("predicted_engagements_median", 0)),
            }
            for c in plan.get("selected_creators", [])
        ]
        diff = {
            "previous_budget_inr": budget,
            "new_budget_inr": budget,
            "budget_delta_inr": 0,
            "previous_allocated_inr": alloc,
            "new_allocated_inr": alloc,
            "previous_views_median": views_med,
            "new_views_median": views_med,
            "views_delta_median": 0,
            "previous_engagements_median": eng_med,
            "new_engagements_median": eng_med,
            "engagements_delta_median": 0,
            "added_creators": [a["creator_id"] for a in allocs],
            "removed_creators": [],
            "retained_creators": [],
            "previous_allocations": [],
            "new_allocations": allocs,
            "tradeoff_notes": ["Original baseline campaign plan generated and preserved as Revision v1."],
        }
        return self.add_revision(
            campaign_id=campaign_id,
            revision_number=int(plan.get("revision_number", 1)),
            prev_budget=budget,
            new_budget=budget,
            diff=diff,
            plan=plan,
            manager_instruction=f"Initial campaign brief: {prompt_text[:240]}",
        )

    def get_revision_snapshot(self, campaign_id: str, revision_id: str) -> Optional[dict[str, Any]]:
        if self.backend_kind == "sqlite":
            try:
                with self._connect_sqlite() as conn:
                    row = conn.execute(
                        """
                        SELECT id, campaign_id, revision_number, manager_instruction,
                               previous_budget_inr, new_budget_inr, change_summary, plan_payload, created_at
                        FROM campaign_revisions
                        WHERE campaign_id = ? AND id = ?
                        """,
                        (campaign_id, revision_id),
                    ).fetchone()
                    if not row:
                        return None
                    return {
                        "revision_id": row["id"],
                        "campaign_id": row["campaign_id"],
                        "revision_number": int(row["revision_number"]),
                        "manager_instruction": row["manager_instruction"],
                        "previous_budget_inr": int(row["previous_budget_inr"]),
                        "new_budget_inr": int(row["new_budget_inr"]),
                        "change_summary": _parse_json_value(row["change_summary"]),
                        "plan": _parse_json_value(row["plan_payload"]),
                        "created_at": row["created_at"],
                    }
            except sqlite3.Error as exc:
                logger.exception("SQLite get_revision_snapshot failed (%s)", type(exc).__name__)
                raise DatabaseError(f"Failed to retrieve revision snapshot ({type(exc).__name__}).") from exc

        with self._connect_postgres() as conn:
            try:
                with conn.cursor() as cur:
                    cur.execute(
                        """
                        SELECT id, campaign_id, revision_number, manager_instruction,
                               previous_budget_inr, new_budget_inr, change_summary, plan_payload, created_at
                        FROM public.campaign_revisions
                        WHERE campaign_id = %s AND id = %s
                        """,
                        (campaign_id, revision_id),
                    )
                    row = cur.fetchone()
                    if not row:
                        return None
                    return {
                        "revision_id": row[0],
                        "campaign_id": row[1],
                        "revision_number": int(row[2]),
                        "manager_instruction": str(row[3] or ""),
                        "previous_budget_inr": int(row[4]),
                        "new_budget_inr": int(row[5]),
                        "change_summary": _parse_json_value(row[6]),
                        "plan": _parse_json_value(row[7]),
                        "created_at": row[8].isoformat() if hasattr(row[8], "isoformat") else str(row[8]),
                    }
            except Exception as exc:
                logger.error("PostgreSQL get_revision_snapshot failed (%s)", type(exc).__name__)
                raise DatabaseError(f"Failed to retrieve revision snapshot from PostgreSQL ({type(exc).__name__}).") from exc

    def approve_campaign(self, campaign_id: str, approved_by: str, approval_note: str) -> Optional[dict[str, Any]]:
        item = self.get_campaign(campaign_id)
        if not item:
            return None
        plan = item["plan"]
        plan["status"] = "approved"
        now = _now_iso()
        plan_str = json.dumps(plan)

        if self.backend_kind == "sqlite":
            try:
                with self._connect_sqlite() as conn:
                    conn.execute(
                        """
                        UPDATE campaigns
                        SET status='approved', approved_by=?, approval_note=?, plan_payload=?, updated_at=?
                        WHERE id=?
                        """,
                        (approved_by, approval_note, plan_str, now, campaign_id),
                    )
            except sqlite3.Error as exc:
                logger.exception("SQLite approve_campaign failed (%s)", type(exc).__name__)
                raise DatabaseError(f"Failed to approve campaign ({type(exc).__name__}).") from exc
        else:
            with self._connect_postgres() as conn:
                try:
                    with conn.cursor() as cur:
                        cur.execute(
                            """
                            UPDATE public.campaigns
                            SET status='approved', approved_by=%s, approval_note=%s, plan_payload=%s::jsonb, updated_at=%s
                            WHERE id=%s
                            """,
                            (approved_by, approval_note, plan_str, now, campaign_id),
                        )
                    conn.commit()
                except Exception as exc:
                    logger.error("PostgreSQL approve_campaign failed (%s)", type(exc).__name__)
                    raise DatabaseError(f"Failed to approve campaign in PostgreSQL ({type(exc).__name__}).") from exc
        return self.get_campaign(campaign_id)

    def get_campaign(self, campaign_id: str) -> Optional[dict[str, Any]]:
        if self.backend_kind == "sqlite":
            try:
                with self._connect_sqlite() as conn:
                    row = conn.execute("SELECT * FROM campaigns WHERE id = ?", (campaign_id,)).fetchone()
                    if not row:
                        return None
                    revs = conn.execute(
                        """
                        SELECT id, campaign_id, revision_number, manager_instruction,
                               previous_budget_inr, new_budget_inr, change_summary, created_at
                        FROM campaign_revisions
                        WHERE campaign_id = ?
                        ORDER BY revision_number DESC, created_at DESC
                        """,
                        (campaign_id,),
                    ).fetchall()
                    return {
                        "id": row["id"],
                        "title": row["title"],
                        "objective_text": row["objective_text"],
                        "objective_type": row["objective_type"],
                        "target_audience": row["target_audience"],
                        "budget_inr": row["budget_inr"],
                        "allocated_inr": row["allocated_inr"],
                        "status": row["status"],
                        "llm_mode": row["llm_mode"],
                        "revision_number": row["revision_number"],
                        "approved_by": row["approved_by"],
                        "approval_note": row["approval_note"],
                        "created_at": row["created_at"],
                        "updated_at": row["updated_at"],
                        "plan": _parse_json_value(row["plan_payload"]),
                        "revisions": [
                            {
                                "revision_id": r["id"],
                                "campaign_id": r["campaign_id"],
                                "revision_number": r["revision_number"],
                                "manager_instruction": r["manager_instruction"],
                                "previous_budget_inr": r["previous_budget_inr"],
                                "new_budget_inr": r["new_budget_inr"],
                                "change_summary": _parse_json_value(r["change_summary"]),
                                "created_at": r["created_at"],
                            }
                            for r in revs
                        ],
                    }
            except sqlite3.Error as exc:
                logger.exception("SQLite get_campaign failed (%s)", type(exc).__name__)
                raise DatabaseError(f"Failed to retrieve campaign ({type(exc).__name__}).") from exc

        with self._connect_postgres() as conn:
            try:
                with conn.cursor() as cur:
                    cur.execute(
                        """
                        SELECT id, title, objective_text, objective_type, target_audience,
                               budget_inr, allocated_inr, status, llm_mode, revision_number,
                               approved_by, approval_note, plan_payload, created_at, updated_at
                        FROM public.campaigns
                        WHERE id = %s
                        """,
                        (campaign_id,),
                    )
                    row = cur.fetchone()
                    if not row:
                        return None
                    cur.execute(
                        """
                        SELECT id, campaign_id, revision_number, manager_instruction,
                               previous_budget_inr, new_budget_inr, change_summary, created_at
                        FROM public.campaign_revisions
                        WHERE campaign_id = %s
                        ORDER BY revision_number DESC, created_at DESC
                        """,
                        (campaign_id,),
                    )
                    revs = cur.fetchall()
                    return {
                        "id": row[0],
                        "title": row[1],
                        "objective_text": row[2],
                        "objective_type": row[3],
                        "target_audience": row[4],
                        "budget_inr": int(row[5]),
                        "allocated_inr": int(row[6]),
                        "status": row[7],
                        "llm_mode": row[8],
                        "revision_number": int(row[9]),
                        "approved_by": row[10],
                        "approval_note": row[11],
                        "plan": _parse_json_value(row[12]),
                        "created_at": row[13].isoformat() if hasattr(row[13], "isoformat") else str(row[13]),
                        "updated_at": row[14].isoformat() if hasattr(row[14], "isoformat") else str(row[14]),
                        "revisions": [
                            {
                                "revision_id": rv[0],
                                "campaign_id": rv[1],
                                "revision_number": int(rv[2]),
                                "manager_instruction": str(rv[3] or ""),
                                "previous_budget_inr": int(rv[4]),
                                "new_budget_inr": int(rv[5]),
                                "change_summary": _parse_json_value(rv[6]),
                                "created_at": rv[7].isoformat() if hasattr(rv[7], "isoformat") else str(rv[7]),
                            }
                            for rv in revs
                        ],
                    }
            except Exception as exc:
                logger.error("PostgreSQL get_campaign failed (%s)", type(exc).__name__)
                raise DatabaseError(f"Failed to retrieve campaign from PostgreSQL ({type(exc).__name__}).") from exc

    def list_campaigns(self, limit: int = 30) -> list[dict[str, Any]]:
        safe_limit = max(1, min(100, int(limit)))
        if self.backend_kind == "sqlite":
            try:
                with self._connect_sqlite() as conn:
                    rows = conn.execute(
                        """
                        SELECT id, title, objective_text, objective_type, target_audience,
                               budget_inr, allocated_inr, status, llm_mode, revision_number,
                               approved_by, created_at, updated_at, plan_payload
                        FROM campaigns
                        ORDER BY updated_at DESC
                        LIMIT ?
                        """,
                        (safe_limit,),
                    ).fetchall()
                    results = []
                    for r in rows:
                        plan = _parse_json_value(r["plan_payload"])
                        results.append(
                            {
                                "id": r["id"],
                                "title": r["title"],
                                "objective_text": r["objective_text"],
                                "objective_type": r["objective_type"],
                                "target_audience": r["target_audience"],
                                "budget_inr": r["budget_inr"],
                                "allocated_inr": r["allocated_inr"],
                                "status": r["status"],
                                "llm_mode": r["llm_mode"],
                                "revision_number": r["revision_number"],
                                "approved_by": r["approved_by"],
                                "created_at": r["created_at"],
                                "updated_at": r["updated_at"],
                                "expected_views_median": plan.get("expected_views_median", 0),
                                "expected_engagements_median": plan.get("expected_engagements_median", 0),
                                "selected_creator_count": len(plan.get("selected_creators", [])),
                            }
                        )
                    return results
            except sqlite3.Error as exc:
                logger.exception("SQLite list_campaigns failed (%s)", type(exc).__name__)
                raise DatabaseError(f"Failed to list campaigns ({type(exc).__name__}).") from exc

        with self._connect_postgres() as conn:
            try:
                with conn.cursor() as cur:
                    cur.execute(
                        """
                        SELECT id, title, objective_text, objective_type, target_audience,
                               budget_inr, allocated_inr, status, llm_mode, revision_number,
                               approved_by, created_at, updated_at, plan_payload
                        FROM public.campaigns
                        ORDER BY updated_at DESC
                        LIMIT %s
                        """,
                        (safe_limit,),
                    )
                    results = []
                    for r in cur.fetchall():
                        plan = _parse_json_value(r[13])
                        results.append(
                            {
                                "id": r[0],
                                "title": r[1],
                                "objective_text": r[2],
                                "objective_type": r[3],
                                "target_audience": r[4],
                                "budget_inr": int(r[5]),
                                "allocated_inr": int(r[6]),
                                "status": r[7],
                                "llm_mode": r[8],
                                "revision_number": int(r[9]),
                                "approved_by": r[10],
                                "created_at": r[11].isoformat() if hasattr(r[11], "isoformat") else str(r[11]),
                                "updated_at": r[12].isoformat() if hasattr(r[12], "isoformat") else str(r[12]),
                                "expected_views_median": plan.get("expected_views_median", 0),
                                "expected_engagements_median": plan.get("expected_engagements_median", 0),
                                "selected_creator_count": len(plan.get("selected_creators", [])),
                            }
                        )
                    return results
            except Exception as exc:
                logger.error("PostgreSQL list_campaigns failed (%s)", type(exc).__name__)
                raise DatabaseError(f"Failed to list campaigns from PostgreSQL ({type(exc).__name__}).") from exc

    def delete_campaign(self, campaign_id: str) -> bool:
        if self.backend_kind == "sqlite":
            try:
                with self._connect_sqlite() as conn:
                    cur = conn.execute("DELETE FROM campaigns WHERE id = ?", (campaign_id,))
                    return cur.rowcount > 0
            except sqlite3.Error as exc:
                logger.exception("SQLite delete_campaign failed (%s)", type(exc).__name__)
                raise DatabaseError(f"Failed to delete campaign ({type(exc).__name__}).") from exc

        with self._connect_postgres() as conn:
            try:
                with conn.cursor() as cur:
                    cur.execute("DELETE FROM public.campaigns WHERE id = %s;", (campaign_id,))
                    deleted = cur.rowcount > 0
                conn.commit()
                return deleted
            except Exception as exc:
                logger.error("PostgreSQL delete_campaign failed (%s)", type(exc).__name__)
                raise DatabaseError(f"Failed to delete campaign in PostgreSQL ({type(exc).__name__}).") from exc

    def restore_revision(self, campaign_id: str, revision_id: str) -> Optional[dict[str, Any]]:
        """
        Restore a previously saved revision snapshot non-destructively by appending a new forward
        revision (preserving the original campaign and full revision history trail).
        """
        cur_record = self.get_campaign(campaign_id)
        if not cur_record:
            return None
        target_snap = self.get_revision_snapshot(campaign_id, revision_id)
        if not target_snap:
            return None

        cur_plan = cur_record["plan"]
        restored_plan = dict(target_snap["plan"])
        next_rev = int(cur_record["revision_number"]) + 1
        restored_plan["campaign_id"] = campaign_id
        restored_plan["revision_number"] = next_rev
        restored_plan["status"] = "draft"
        restored_plan["created_at"] = _now_iso()

        prev_ids = [c["creator_id"] for c in cur_plan.get("selected_creators", [])]
        new_ids = [c["creator_id"] for c in restored_plan.get("selected_creators", [])]
        added = [cid for cid in new_ids if cid not in prev_ids]
        removed = [cid for cid in prev_ids if cid not in new_ids]
        retained = [cid for cid in new_ids if cid in prev_ids]

        def _snap_allocs(plan_dict: dict[str, Any]) -> list[dict[str, Any]]:
            return [
                {
                    "creator_id": c.get("creator_id", ""),
                    "display_label": c.get("display_label", ""),
                    "primary_niche": c.get("primary_niche", ""),
                    "tier": c.get("tier", ""),
                    "deliverables": int(c.get("deliverables", 1)),
                    "allocated_inr": int(c.get("allocated_inr", 0)),
                    "budget_share_pct": float(c.get("budget_share_pct", 0.0)),
                    "predicted_views_median": int(c.get("predicted_views_median", 0)),
                    "predicted_engagements_median": int(c.get("predicted_engagements_median", 0)),
                }
                for c in plan_dict.get("selected_creators", [])
            ]

        prev_budget = int(cur_plan.get("total_budget_inr", cur_record["budget_inr"]))
        new_budget = int(restored_plan.get("total_budget_inr", target_snap["new_budget_inr"]))
        prev_views = int(cur_plan.get("expected_views_median", 0))
        new_views = int(restored_plan.get("expected_views_median", 0))
        prev_eng = int(cur_plan.get("expected_engagements_median", 0))
        new_eng = int(restored_plan.get("expected_engagements_median", 0))

        instruction = f"Restored revision v{target_snap['revision_number']} ({revision_id})"
        diff = {
            "previous_budget_inr": prev_budget,
            "new_budget_inr": new_budget,
            "budget_delta_inr": new_budget - prev_budget,
            "previous_allocated_inr": int(cur_plan.get("total_allocated_inr", 0)),
            "new_allocated_inr": int(restored_plan.get("total_allocated_inr", 0)),
            "previous_views_median": prev_views,
            "new_views_median": new_views,
            "views_delta_median": new_views - prev_views,
            "previous_engagements_median": prev_eng,
            "new_engagements_median": new_eng,
            "engagements_delta_median": new_eng - prev_eng,
            "added_creators": added,
            "removed_creators": removed,
            "retained_creators": retained,
            "previous_allocations": _snap_allocs(cur_plan),
            "new_allocations": _snap_allocs(restored_plan),
            "tradeoff_notes": [
                f"{instruction} while preserving full prior history (created Revision v{next_rev}).",
                f"Budget shifted by ₹{new_budget - prev_budget:+,}; roster changes: +{len(added)} added / -{len(removed)} removed / {len(retained)} retained.",
            ],
        }

        self.save_campaign(restored_plan, cur_record["objective_text"])
        new_rev_id = self.add_revision(
            campaign_id=campaign_id,
            revision_number=next_rev,
            prev_budget=prev_budget,
            new_budget=new_budget,
            diff=diff,
            plan=restored_plan,
            manager_instruction=instruction,
        )
        return {
            "updated_plan": restored_plan,
            "diff": diff,
            "revision_id": new_rev_id,
        }
