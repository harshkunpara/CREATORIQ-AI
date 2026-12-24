"""Tests for SQLite & PostgreSQL persistence across campaigns, revisions, creators, settings, and non-fallback errors."""

from __future__ import annotations

import sqlite3
import sys
from datetime import datetime, timezone
from pathlib import Path
from types import SimpleNamespace

import pytest

from backend.app.db import CampaignRepository, DatabaseError


def _sample_plan(cid: str | None = None, budget: int = 1_000_000, rev: int = 1) -> dict:
    return {
        "campaign_id": cid,
        "revision_number": rev,
        "status": "draft",
        "total_budget_inr": budget,
        "total_allocated_inr": int(budget * 0.9),
        "expected_views_median": 500_000,
        "expected_engagements_median": 25_000,
        "selected_creators": [{"creator_id": "CR-IN-0001"}],
        "constraints": {
            "campaign_title": "Test Sunscreen Launch",
            "objective_type": "engagement",
            "target_audience": "Ages 18-25",
            "relevant_niches": ["Skincare & Beauty"],
            "llm_mode": "deterministic_fallback",
        },
    }


def test_sqlite_full_lifecycle_revisions_settings_and_creators(tmp_path: Path) -> None:
    db_file = tmp_path / "test_creatoriq.db"
    repo = CampaignRepository(db_path=str(db_file), database_url="")
    assert repo.backend_kind == "sqlite"
    assert repo.ping() is True

    # Settings round-trip persists cleanly across new repository instances
    updated_s = repo.update_settings(
        gemini_model="gemini-4-neon",
        default_max_creator_share_pct=30.0,
        default_risk_tolerance="strict",
    )
    assert updated_s["gemini_model"] == "gemini-4-neon"
    repo2 = CampaignRepository(db_path=str(db_file), database_url="")
    reloaded_s = repo2.get_settings()
    assert reloaded_s == {
        "gemini_model": "gemini-4-neon",
        "default_max_creator_share_pct": 30.0,
        "default_risk_tolerance": "strict",
    }

    # Creator catalog upsert & count
    inserted = repo.upsert_creators(
        [
            {
                "creator_id": "CR-IN-0001",
                "display_label": "Beauty Creator 1",
                "primary_category": "Howto & Style",
                "primary_niche": "Skincare & Beauty",
                "region": "IN",
                "tier": "Micro",
                "post_count": 12,
                "estimated_followers": 55_000,
                "follower_source": "view_calibrated_proxy",
                "median_views": 180_000,
                "mean_views": 210_000,
                "median_eng_rate": 0.065,
                "mean_eng_rate": 0.068,
                "views_cv": 0.35,
                "max_to_median_ratio": 1.8,
                "estimated_cost_inr": 140_000,
                "cost_basis_note": "Simulated benchmark",
                "pred_views_median": 190_000,
                "pred_views_low80": 110_000,
                "pred_views_high80": 310_000,
                "pred_eng_median": 12_500,
                "pred_eng_rate_pct": 6.58,
                "auditor_risk_label": "LOW_RISK",
                "auditor_anomaly_score": 0.12,
                "consistency_score": 86,
                "auditor_risk_signals": ["Consistent engagement profile"],
                "topic_keywords": ["skincare", "sunscreen"],
            }
        ]
    )
    assert inserted == 1
    assert repo.count_creators() == 1

    # Campaign create, revision history, approval & listing
    plan_v1 = _sample_plan(budget=1_000_000, rev=1)
    cid = repo.save_campaign(plan_v1, "Launch sunscreen for college students 10L")
    assert cid.startswith("CMP-")

    loaded = repo.get_campaign(cid)
    assert loaded is not None
    assert loaded["budget_inr"] == 1_000_000
    assert loaded["revisions"] == []

    plan_v2 = _sample_plan(cid=cid, budget=600_000, rev=2)
    repo.save_campaign(plan_v2, "Launch sunscreen for college students 10L")
    rev_id = repo.add_revision(
        campaign_id=cid,
        revision_number=2,
        prev_budget=1_000_000,
        new_budget=600_000,
        diff={"budget_delta_inr": -400_000},
        plan=plan_v2,
    )
    assert rev_id.startswith("REV-")

    approved = repo.approve_campaign(cid, "QA Reviewer", "Approved for Q2")
    assert approved is not None
    assert approved["status"] == "approved"
    assert approved["approved_by"] == "QA Reviewer"
    assert approved["revision_number"] == 2
    assert len(approved["revisions"]) == 1
    assert approved["revisions"][0]["revision_id"] == rev_id
    assert approved["revisions"][0]["new_budget_inr"] == 600_000

    # Baseline ensure + restore previous revision non-destructively
    rev1_id = repo.add_revision(
        campaign_id=cid,
        revision_number=1,
        prev_budget=1_000_000,
        new_budget=1_000_000,
        diff={"budget_delta_inr": 0, "tradeoff_notes": ["Original v1"]},
        plan=plan_v1,
        manager_instruction="Initial brief",
    )
    restored = repo.restore_revision(cid, rev1_id)
    assert restored is not None
    assert restored["updated_plan"]["revision_number"] == 3
    assert restored["updated_plan"]["total_budget_inr"] == 1_000_000
    after_restore = repo.get_campaign(cid)
    assert after_restore is not None
    assert len(after_restore["revisions"]) == 3

    history = repo.list_campaigns(limit=10)
    assert len(history) == 1
    assert history[0]["id"] == cid

    assert repo.delete_campaign(cid) is True
    assert repo.get_campaign(cid) is None
    assert repo.delete_campaign(cid) is False


def test_production_without_database_url_fails_without_sqlite_fallback(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    monkeypatch.setattr("backend.app.config.settings.app_env", "production")
    monkeypatch.setattr("backend.app.config.settings.database_url", "")
    with pytest.raises(DatabaseError):
        CampaignRepository(db_path=str(tmp_path / "blocked.db"))
    assert not (tmp_path / "blocked.db").exists()


def test_sqlite_migrates_legacy_column_names(tmp_path: Path) -> None:
    db_file = tmp_path / "legacy.db"
    with sqlite3.connect(db_file) as conn:
        conn.executescript(
            """
            CREATE TABLE campaigns (
                id TEXT PRIMARY KEY,
                title TEXT NOT NULL,
                objective_text TEXT NOT NULL,
                objective_type TEXT NOT NULL,
                target_audience TEXT NOT NULL,
                budget_inr INTEGER NOT NULL,
                allocated_inr INTEGER NOT NULL,
                status TEXT NOT NULL,
                llm_mode TEXT NOT NULL,
                revision_number INTEGER NOT NULL,
                approved_by TEXT,
                approval_note TEXT,
                plan_json TEXT NOT NULL,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );
            CREATE TABLE campaign_revisions (
                id TEXT PRIMARY KEY,
                campaign_id TEXT NOT NULL,
                revision_number INTEGER NOT NULL,
                previous_budget_inr INTEGER NOT NULL,
                new_budget_inr INTEGER NOT NULL,
                change_summary_json TEXT NOT NULL,
                plan_json TEXT NOT NULL,
                created_at TEXT NOT NULL
            );
            """
        )

    repo = CampaignRepository(db_path=str(db_file), database_url="")
    cid = repo.save_campaign(_sample_plan(), "Legacy upgrade prompt")
    loaded = repo.get_campaign(cid)
    assert loaded is not None
    assert loaded["id"] == cid


def test_postgres_unreachable_does_not_fallback_and_masks_dsn(tmp_path: Path) -> None:
    secret_pw = "SuperSecretPgPass123"
    dsn = f"postgresql://postgres:{secret_pw}@127.0.0.1:59999/creatoriq"
    with pytest.raises(DatabaseError) as exc_info:
        CampaignRepository(db_path=str(tmp_path / "should_not_use.db"), database_url=dsn)

    assert secret_pw not in str(exc_info.value)
    assert not (tmp_path / "should_not_use.db").exists()


def test_postgres_queries_use_unified_schema_and_return_revisions(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    executed: list[tuple[str, object]] = []
    fake_now = datetime(2026, 12, 25, 1, 0, tzinfo=timezone.utc)
    stored_plan = _sample_plan(cid="CMP-PG1234", budget=600_000, rev=2)
    persisted_settings = ["gemini-helium", 35.0, "moderate"]

    class FakeCursor:
        def __init__(self) -> None:
            self._rows: list[tuple] = []
            self.rowcount: int = 0

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def execute(self, sql: str, params=None) -> None:
            norm = " ".join(sql.split())
            executed.append((norm, params))
            self.rowcount = 1 if "DELETE FROM public.campaigns" in norm else 0
            if "SELECT 1;" in norm:
                self._rows = [(1,)]
            elif "FROM information_schema.columns" in norm:
                self._rows = [("text",)]
            elif "SELECT COUNT(*) FROM public.creators" in norm:
                self._rows = [(5073,)]
            elif "SELECT gemini_model, default_max_creator_share_pct, default_risk_tolerance FROM public.app_settings" in norm:
                self._rows = [tuple(persisted_settings)]
            elif "INSERT INTO public.app_settings" in norm and params and len(params) >= 4:
                persisted_settings[0] = params[0]
                persisted_settings[1] = params[1]
                persisted_settings[2] = params[2]
                self._rows = []
            elif "FROM public.campaigns WHERE id = %s" in norm:
                self._rows = [
                    (
                        "CMP-PG1234",
                        "Test Sunscreen Launch",
                        "Launch sunscreen",
                        "engagement",
                        "Ages 18-25",
                        600_000,
                        540_000,
                        "draft",
                        "deterministic_fallback",
                        2,
                        None,
                        None,
                        stored_plan,
                        fake_now,
                        fake_now,
                    )
                ]
            elif "FROM public.campaign_revisions WHERE campaign_id = %s AND id = %s" in norm:
                self._rows = [
                    ("REV-PG0001", "CMP-PG1234", 1, "Initial brief", 1_000_000, 1_000_000, {"budget_delta_inr": 0}, stored_plan, fake_now),
                ]
            elif "FROM public.campaign_revisions WHERE campaign_id = %s" in norm:
                self._rows = [
                    ("REV-PG0002", "CMP-PG1234", 2, "Reduce budget to 6L", 1_000_000, 600_000, {"budget_delta_inr": -400_000}, fake_now),
                ]
            elif "FROM public.campaigns ORDER BY updated_at DESC" in norm:
                self._rows = [
                    (
                        "CMP-PG1234",
                        "Test Sunscreen Launch",
                        "Launch sunscreen",
                        "engagement",
                        "Ages 18-25",
                        600_000,
                        540_000,
                        "draft",
                        "deterministic_fallback",
                        2,
                        None,
                        fake_now,
                        fake_now,
                        stored_plan,
                    )
                ]
            else:
                self._rows = []

        def executemany(self, sql: str, seq_params) -> None:
            norm = " ".join(sql.split())
            executed.append((norm, len(list(seq_params))))

        def fetchone(self):
            return self._rows[0] if self._rows else None

        def fetchall(self):
            return self._rows

    class FakeConn:
        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def cursor(self):
            return FakeCursor()

        def commit(self) -> None:
            return None

    fake_psycopg = SimpleNamespace(connect=lambda *args, **kwargs: FakeConn())
    monkeypatch.setitem(sys.modules, "psycopg", fake_psycopg)

    repo = CampaignRepository(db_path=str(tmp_path / "unused.db"), database_url="postgresql://postgres:pw@db.example.com:5432/postgres")
    assert repo.backend_kind == "postgresql"
    assert repo.ping() is True
    assert repo.count_creators() == 5073

    s_upd = repo.update_settings(gemini_model="gemini-4-carbon", default_max_creator_share_pct=25.0, default_risk_tolerance="strict")
    assert s_upd["gemini_model"] == "gemini-4-carbon"
    assert repo.get_settings()["default_max_creator_share_pct"] == 25.0

    repo.save_campaign(_sample_plan(cid="CMP-PG1234", budget=1_000_000, rev=1), "Launch sunscreen")
    repo.add_revision("CMP-PG1234", 2, 1_000_000, 600_000, {"budget_delta_inr": -400_000}, stored_plan, "Reduce to 6L")
    detail = repo.get_campaign("CMP-PG1234")
    listing = repo.list_campaigns(limit=5)

    assert detail is not None
    assert len(detail["revisions"]) == 1
    assert detail["revisions"][0]["revision_id"] == "REV-PG0002"
    assert detail["revisions"][0]["revision_number"] == 2
    restored_pg = repo.restore_revision("CMP-PG1234", "REV-PG0001")
    assert restored_pg is not None
    assert restored_pg["updated_plan"]["revision_number"] == 3
    assert len(listing) == 1
    assert all("creatoriq_campaigns" not in sql for sql, _ in executed)
    assert any("public.campaigns" in sql for sql, _ in executed)
    assert any("public.campaign_revisions" in sql for sql, _ in executed)
    assert any("public.app_settings" in sql for sql, _ in executed)
    assert repo.delete_campaign("CMP-PG1234") is True
    assert any("DELETE FROM public.campaigns" in sql for sql, _ in executed)
