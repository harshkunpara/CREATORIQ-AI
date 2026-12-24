"""
Persistence layer supporting local SQLite out-of-the-box and PostgreSQL/Supabase via DATABASE_URL.
Stores campaign plans, budget revision trails, and approvals cleanly.
"""

from __future__ import annotations

import json
import sqlite3
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Optional

from backend.app.config import settings


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


class CampaignRepository:
    def __init__(self, db_path: str | None = None) -> None:
        self.db_path = db_path or settings.sqlite_path
        self.backend_kind = "postgresql" if settings.database_url else "sqlite"
        if self.backend_kind == "sqlite":
            Path(self.db_path).parent.mkdir(parents=True, exist_ok=True)
            self._init_sqlite()
        else:
            try:
                self._init_postgres()
            except Exception:
                # Fall back cleanly to SQLite if Postgres URL fails locally, never crash silently
                self.backend_kind = "sqlite"
                self._init_sqlite()

    def _connect_sqlite(self) -> sqlite3.Connection:
        conn = sqlite3.connect(self.db_path)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys = ON;")
        return conn

    def _init_sqlite(self) -> None:
        with self._connect_sqlite() as conn:
            conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS campaigns (
                    id TEXT PRIMARY KEY,
                    title TEXT NOT NULL,
                    objective_text TEXT NOT NULL,
                    objective_type TEXT NOT NULL,
                    target_audience TEXT NOT NULL,
                    budget_inr INTEGER NOT NULL,
                    allocated_inr INTEGER NOT NULL,
                    status TEXT NOT NULL DEFAULT 'draft',
                    llm_mode TEXT NOT NULL,
                    revision_number INTEGER NOT NULL DEFAULT 1,
                    approved_by TEXT,
                    approval_note TEXT,
                    plan_json TEXT NOT NULL,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS campaign_revisions (
                    id TEXT PRIMARY KEY,
                    campaign_id TEXT NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
                    revision_number INTEGER NOT NULL,
                    previous_budget_inr INTEGER NOT NULL,
                    new_budget_inr INTEGER NOT NULL,
                    change_summary_json TEXT NOT NULL,
                    plan_json TEXT NOT NULL,
                    created_at TEXT NOT NULL
                );
                """
            )

    def _init_postgres(self) -> None:
        import psycopg

        with psycopg.connect(settings.database_url) as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    CREATE TABLE IF NOT EXISTS creatoriq_campaigns (
                        id TEXT PRIMARY KEY,
                        title TEXT NOT NULL,
                        objective_text TEXT NOT NULL,
                        objective_type TEXT NOT NULL,
                        target_audience TEXT NOT NULL,
                        budget_inr BIGINT NOT NULL,
                        allocated_inr BIGINT NOT NULL,
                        status TEXT NOT NULL DEFAULT 'draft',
                        llm_mode TEXT NOT NULL,
                        revision_number INTEGER NOT NULL DEFAULT 1,
                        approved_by TEXT,
                        approval_note TEXT,
                        plan_json JSONB NOT NULL,
                        created_at TIMESTAMPTZ NOT NULL,
                        updated_at TIMESTAMPTZ NOT NULL
                    );
                    CREATE TABLE IF NOT EXISTS creatoriq_campaign_revisions (
                        id TEXT PRIMARY KEY,
                        campaign_id TEXT NOT NULL REFERENCES creatoriq_campaigns(id) ON DELETE CASCADE,
                        revision_number INTEGER NOT NULL,
                        previous_budget_inr BIGINT NOT NULL,
                        new_budget_inr BIGINT NOT NULL,
                        change_summary_json JSONB NOT NULL,
                        plan_json JSONB NOT NULL,
                        created_at TIMESTAMPTZ NOT NULL
                    );
                    """
                )
            conn.commit()

    def save_campaign(self, plan: dict[str, Any], prompt_text: str) -> str:
        cid = plan.get("campaign_id") or f"CMP-{uuid.uuid4().hex[:8].upper()}"
        plan["campaign_id"] = cid
        now = _now_iso()
        constraints = plan["constraints"]
        title = constraints["campaign_title"]
        obj_type = constraints["objective_type"]
        audience = constraints["target_audience"]
        budget_inr = int(plan["total_budget_inr"])
        allocated_inr = int(plan["total_allocated_inr"])
        status = plan.get("status", "draft")
        llm_mode = constraints.get("llm_mode", "deterministic_fallback")
        rev = int(plan.get("revision_number", 1))
        plan_str = json.dumps(plan)

        if self.backend_kind == "sqlite":
            with self._connect_sqlite() as conn:
                conn.execute(
                    """
                    INSERT INTO campaigns (id, title, objective_text, objective_type, target_audience, budget_inr, allocated_inr, status, llm_mode, revision_number, plan_json, created_at, updated_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    ON CONFLICT(id) DO UPDATE SET
                        title=excluded.title,
                        objective_type=excluded.objective_type,
                        target_audience=excluded.target_audience,
                        budget_inr=excluded.budget_inr,
                        allocated_inr=excluded.allocated_inr,
                        status=excluded.status,
                        revision_number=excluded.revision_number,
                        plan_json=excluded.plan_json,
                        updated_at=excluded.updated_at
                    """,
                    (cid, title, prompt_text, obj_type, audience, budget_inr, allocated_inr, status, llm_mode, rev, plan_str, now, now),
                )
        else:
            import psycopg

            with psycopg.connect(settings.database_url) as conn:
                with conn.cursor() as cur:
                    cur.execute(
                        """
                        INSERT INTO creatoriq_campaigns (id, title, objective_text, objective_type, target_audience, budget_inr, allocated_inr, status, llm_mode, revision_number, plan_json, created_at, updated_at)
                        VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s::jsonb, %s, %s)
                        ON CONFLICT(id) DO UPDATE SET
                            title=EXCLUDED.title,
                            objective_type=EXCLUDED.objective_type,
                            target_audience=EXCLUDED.target_audience,
                            budget_inr=EXCLUDED.budget_inr,
                            allocated_inr=EXCLUDED.allocated_inr,
                            status=EXCLUDED.status,
                            revision_number=EXCLUDED.revision_number,
                            plan_json=EXCLUDED.plan_json,
                            updated_at=EXCLUDED.updated_at
                        """,
                        (cid, title, prompt_text, obj_type, audience, budget_inr, allocated_inr, status, llm_mode, rev, plan_str, now, now),
                    )
                conn.commit()
        return cid

    def add_revision(self, campaign_id: str, revision_number: int, prev_budget: int, new_budget: int, diff: dict[str, Any], plan: dict[str, Any]) -> None:
        rev_id = f"REV-{uuid.uuid4().hex[:8].upper()}"
        now = _now_iso()
        if self.backend_kind == "sqlite":
            with self._connect_sqlite() as conn:
                conn.execute(
                    """
                    INSERT INTO campaign_revisions (id, campaign_id, revision_number, previous_budget_inr, new_budget_inr, change_summary_json, plan_json, created_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (rev_id, campaign_id, revision_number, prev_budget, new_budget, json.dumps(diff), json.dumps(plan), now),
                )
        else:
            import psycopg

            with psycopg.connect(settings.database_url) as conn:
                with conn.cursor() as cur:
                    cur.execute(
                        """
                        INSERT INTO creatoriq_campaign_revisions (id, campaign_id, revision_number, previous_budget_inr, new_budget_inr, change_summary_json, plan_json, created_at)
                        VALUES (%s, %s, %s, %s, %s, %s::jsonb, %s::jsonb, %s)
                        """,
                        (rev_id, campaign_id, revision_number, prev_budget, new_budget, json.dumps(diff), json.dumps(plan), now),
                    )
                conn.commit()

    def approve_campaign(self, campaign_id: str, approved_by: str, approval_note: str) -> Optional[dict[str, Any]]:
        item = self.get_campaign(campaign_id)
        if not item:
            return None
        plan = item["plan"]
        plan["status"] = "approved"
        now = _now_iso()
        if self.backend_kind == "sqlite":
            with self._connect_sqlite() as conn:
                conn.execute(
                    """
                    UPDATE campaigns SET status='approved', approved_by=?, approval_note=?, plan_json=?, updated_at=? WHERE id=?
                    """,
                    (approved_by, approval_note, json.dumps(plan), now, campaign_id),
                )
        else:
            import psycopg

            with psycopg.connect(settings.database_url) as conn:
                with conn.cursor() as cur:
                    cur.execute(
                        """
                        UPDATE creatoriq_campaigns SET status='approved', approved_by=%s, approval_note=%s, plan_json=%s::jsonb, updated_at=%s WHERE id=%s
                        """,
                        (approved_by, approval_note, json.dumps(plan), now, campaign_id),
                    )
                conn.commit()
        return self.get_campaign(campaign_id)

    def get_campaign(self, campaign_id: str) -> Optional[dict[str, Any]]:
        if self.backend_kind == "sqlite":
            with self._connect_sqlite() as conn:
                row = conn.execute("SELECT * FROM campaigns WHERE id = ?", (campaign_id,)).fetchone()
                if not row:
                    return None
                revs = conn.execute(
                    "SELECT revision_number, previous_budget_inr, new_budget_inr, change_summary_json, created_at FROM campaign_revisions WHERE campaign_id = ? ORDER BY revision_number DESC",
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
                    "plan": json.loads(row["plan_json"]),
                    "revisions": [
                        {
                            "revision_number": r["revision_number"],
                            "previous_budget_inr": r["previous_budget_inr"],
                            "new_budget_inr": r["new_budget_inr"],
                            "change_summary": json.loads(r["change_summary_json"]),
                            "created_at": r["created_at"],
                        }
                        for r in revs
                    ],
                }
        import psycopg

        with psycopg.connect(settings.database_url) as conn:
            with conn.cursor() as cur:
                cur.execute("SELECT id, title, objective_text, objective_type, target_audience, budget_inr, allocated_inr, status, llm_mode, revision_number, approved_by, approval_note, plan_json, created_at, updated_at FROM creatoriq_campaigns WHERE id = %s", (campaign_id,))
                row = cur.fetchone()
                if not row:
                    return None
                return {
                    "id": row[0],
                    "title": row[1],
                    "objective_text": row[2],
                    "objective_type": row[3],
                    "target_audience": row[4],
                    "budget_inr": row[5],
                    "allocated_inr": row[6],
                    "status": row[7],
                    "llm_mode": row[8],
                    "revision_number": row[9],
                    "approved_by": row[10],
                    "approval_note": row[11],
                    "plan": row[12] if isinstance(row[12], dict) else json.loads(row[12]),
                    "created_at": str(row[13]),
                    "updated_at": str(row[14]),
                    "revisions": [],
                }

    def list_campaigns(self, limit: int = 30) -> list[dict[str, Any]]:
        if self.backend_kind == "sqlite":
            with self._connect_sqlite() as conn:
                rows = conn.execute(
                    "SELECT id, title, objective_text, objective_type, target_audience, budget_inr, allocated_inr, status, llm_mode, revision_number, approved_by, created_at, updated_at, plan_json FROM campaigns ORDER BY updated_at DESC LIMIT ?",
                    (limit,),
                ).fetchall()
                results = []
                for r in rows:
                    plan = json.loads(r["plan_json"])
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
        import psycopg

        with psycopg.connect(settings.database_url) as conn:
            with conn.cursor() as cur:
                cur.execute(
                    "SELECT id, title, objective_text, objective_type, target_audience, budget_inr, allocated_inr, status, llm_mode, revision_number, approved_by, created_at, updated_at, plan_json FROM creatoriq_campaigns ORDER BY updated_at DESC LIMIT %s",
                    (limit,),
                )
                results = []
                for r in cur.fetchall():
                    plan = r[13] if isinstance(r[13], dict) else json.loads(r[13])
                    results.append(
                        {
                            "id": r[0],
                            "title": r[1],
                            "objective_text": r[2],
                            "objective_type": r[3],
                            "target_audience": r[4],
                            "budget_inr": r[5],
                            "allocated_inr": r[6],
                            "status": r[7],
                            "llm_mode": r[8],
                            "revision_number": r[9],
                            "approved_by": r[10],
                            "created_at": str(r[11]),
                            "updated_at": str(r[12]),
                            "expected_views_median": plan.get("expected_views_median", 0),
                            "expected_engagements_median": plan.get("expected_engagements_median", 0),
                            "selected_creator_count": len(plan.get("selected_creators", [])),
                        }
                    )
                return results
