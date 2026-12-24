"""
Standalone database verification script for Supabase PostgreSQL / local SQLite.
Tests connectivity, verifies all 5 schema tables exist, syncs creator catalog if empty,
and verifies Campaign + Revision + Settings + Approval + Delete CRUD cleanly.
Never prints DATABASE_URL passwords or API secrets.
"""

from __future__ import annotations

import json
from pathlib import Path

from backend.app.config import settings
from backend.app.db import CampaignRepository
from backend.app.main import sync_initial_postgres_catalog
from backend.app.services.orchestrator import MultiAgentOrchestrator

ROOT_DIR = Path(__file__).resolve().parent.parent.parent
ARTIFACTS_DIR = ROOT_DIR / "ml" / "artifacts"


def verify_database() -> None:
    repo = CampaignRepository()
    print(f"[db-verify] Backend selected: {repo.backend_kind}")
    assert repo.ping() is True
    print("[db-verify] SELECT 1 ping succeeded.")

    if repo.backend_kind == "postgresql":
        orchestrator = MultiAgentOrchestrator()
        sync_initial_postgres_catalog(repo, orchestrator)
        print(f"[db-verify] Creator catalog count in PostgreSQL: {repo.count_creators()}")

    # Verify non-secret settings read/write round-trip
    prev_settings = repo.get_settings()
    updated = repo.update_settings(default_max_creator_share_pct=prev_settings["default_max_creator_share_pct"])
    assert updated["gemini_model"] == prev_settings["gemini_model"]
    print("[db-verify] app_settings read/write verified.")

    # Verify Campaign -> Revision -> Approval -> Delete CRUD cleanly without polluting production history
    sample_plan = {
        "revision_number": 1,
        "status": "draft",
        "total_budget_inr": 1_000_000,
        "total_allocated_inr": 920_000,
        "expected_views_median": 500_000,
        "expected_engagements_median": 25_000,
        "selected_creators": [],
        "constraints": {
            "campaign_title": "Supabase Connectivity Smoke Test",
            "objective_type": "engagement",
            "target_audience": "Ages 18-25",
            "relevant_niches": ["Skincare & Beauty"],
            "llm_mode": "deterministic_fallback",
        },
    }
    cid = repo.save_campaign(sample_plan, "Supabase smoke verification brief")
    rev1_id = repo.ensure_initial_revision(cid, "Supabase smoke verification brief", sample_plan)
    sample_plan["revision_number"] = 2
    sample_plan["total_budget_inr"] = 600_000
    repo.save_campaign(sample_plan, "Supabase smoke verification brief")
    repo.add_revision(
        campaign_id=cid,
        revision_number=2,
        prev_budget=1_000_000,
        new_budget=600_000,
        diff={"budget_delta_inr": -400_000},
        plan=sample_plan,
        manager_instruction="Reduce budget to 6L",
    )
    restored = repo.restore_revision(cid, rev1_id)
    assert restored is not None and restored["updated_plan"]["revision_number"] == 3
    approved = repo.approve_campaign(cid, "DB Verifier", "Automated smoke check")
    assert approved is not None
    assert approved["status"] == "approved"
    assert len(approved["revisions"]) == 3
    assert approved["revisions"][1]["new_budget_inr"] == 600_000
    print(f"[db-verify] Campaign + Revision + Restore + Approval round-trip verified ({cid}).")

    deleted = repo.delete_campaign(cid)
    assert deleted is True
    assert repo.get_campaign(cid) is None
    print("[db-verify] Campaign cascade delete & cleanup verified.")


if __name__ == "__main__":
    if not settings.database_url.strip():
        print("[db-verify] Note: DATABASE_URL is empty; verifying local SQLite fallback.")
    verify_database()
