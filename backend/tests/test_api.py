"""End-to-end FastAPI API integration tests covering full 10-step manager workflow & revisions."""

from __future__ import annotations

from fastapi.testclient import TestClient
from backend.app.main import app


def test_full_campaign_workflow_api() -> None:
    with TestClient(app) as client:
        # 1. Health check
        h = client.get("/api/health")
        assert h.status_code == 200
        assert h.json()["status"] == "ok"
        assert h.json()["total_creators_loaded"] > 1000

        # 2. Analyze natural language prompt
        ana = client.post(
            "/api/campaign/analyze",
            json={
                "prompt": "We are launching a sunscreen brand for college students. Our target audience is 18–25 years old. We have a marketing budget of ₹10,00,000 and want maximum authentic engagement."
            },
        )
        assert ana.status_code == 200
        assert ana.json()["budget_inr"] == 1_000_000

        # 3. Generate multi-agent campaign plan + Unified Decision Summary + Explainable Alternatives
        gen = client.post(
            "/api/campaign/generate-plan",
            json={
                "prompt": "We are launching a sunscreen brand for college students. Our target audience is 18–25 years old. We have a marketing budget of ₹10,00,000 and want maximum authentic engagement.",
            },
        )
        assert gen.status_code == 200
        plan = gen.json()
        cid = plan["campaign_id"]
        assert cid
        assert plan["revision_number"] == 1
        assert plan["total_budget_inr"] == 1_000_000
        assert plan["total_allocated_inr"] <= 1_000_000
        assert len(plan["selected_creators"]) >= 3
        assert len(plan["agent_traces"]) == 3
        assert plan["decision_summary"] is not None
        assert plan["selected_creators"][0]["objective_contribution_note"]
        if plan["rejected_alternatives"]:
            assert plan["rejected_alternatives"][0]["rejection_category"] in (
                "risk",
                "insufficient_evidence",
                "budget",
                "performance",
            )

        # 4. NL Revision A: Reduce budget using natural language to ₹6,00,000
        nl_6l = client.post(
            "/api/campaign/revise-nl",
            json={"campaign_id": cid, "instruction": "Reduce the campaign budget to ₹6,00,000."},
        )
        assert nl_6l.status_code == 200
        d_6l = nl_6l.json()
        assert d_6l["action_type"] == "recalculate"
        p_6l = d_6l["recalculate_result"]["updated_plan"]
        assert p_6l["total_budget_inr"] == 600_000
        assert p_6l["total_allocated_inr"] <= 600_000
        assert p_6l["revision_number"] == 2
        assert d_6l["recalculate_result"]["diff"]["budget_delta_inr"] == -400_000

        # 5. NL Revision B: Percentage reduction ("reduced by 20%")
        nl_pct = client.post(
            "/api/campaign/revise-nl",
            json={"campaign_id": cid, "instruction": "Show what happens if the budget is reduced by 20%."},
        )
        assert nl_pct.status_code == 200
        d_pct = nl_pct.json()
        assert d_pct["action_type"] == "recalculate"
        assert d_pct["recalculate_result"]["updated_plan"]["total_budget_inr"] == 480_000
        assert d_pct["recalculate_result"]["updated_plan"]["total_allocated_inr"] <= 480_000
        assert d_pct["recalculate_result"]["updated_plan"]["revision_number"] == 3

        # 6. NL Revision C: Exclude a creator and verify exclusion persists across subsequent recalculation
        excl_target = d_pct["recalculate_result"]["updated_plan"]["selected_creators"][0]["creator_id"]
        nl_excl = client.post(
            "/api/campaign/revise-nl",
            json={"campaign_id": cid, "instruction": f"Remove {excl_target}"},
        )
        assert nl_excl.status_code == 200
        p_excl = nl_excl.json()["recalculate_result"]["updated_plan"]
        assert excl_target not in {c["creator_id"] for c in p_excl["selected_creators"]}
        assert excl_target in p_excl["applied_excluded_creator_ids"]

        # 7. NL Revision D: Request replacement of another creator + preserve previous exclusion
        replace_target = p_excl["selected_creators"][0]["creator_id"]
        nl_rep = client.post(
            "/api/campaign/revise-nl",
            json={"campaign_id": cid, "instruction": f"Replace {replace_target} with a better alternative."},
        )
        assert nl_rep.status_code == 200
        p_rep = nl_rep.json()["recalculate_result"]["updated_plan"]
        new_ids_after_replace = {c["creator_id"] for c in p_rep["selected_creators"]}
        assert excl_target not in new_ids_after_replace
        assert replace_target not in new_ids_after_replace
        assert len(p_rep["selected_creators"]) >= 1
        assert p_rep["expected_views_low80"] <= p_rep["expected_views_median"] <= p_rep["expected_views_high80"]

        # 8. NL Explanation query & Clarification check (no unwanted revision bump)
        explain_target = p_rep["selected_creators"][0]["creator_id"]
        nl_exp = client.post(
            "/api/campaign/revise-nl",
            json={"campaign_id": cid, "instruction": f"Explain why {explain_target} was selected."},
        )
        assert nl_exp.status_code == 200
        assert nl_exp.json()["action_type"] == "explain"
        assert explain_target in nl_exp.json()["answer_text"]

        nl_ambig = client.post(
            "/api/campaign/revise-nl",
            json={"campaign_id": cid, "instruction": "Remove a creator"},
        )
        assert nl_ambig.status_code == 200
        assert nl_ambig.json()["action_type"] == "clarification_needed"
        assert nl_ambig.json()["clarification_needed"] is True

        # 9. Approve & export CSV / PDF
        app_resp = client.post(f"/api/campaign/{cid}/approve", json={"approved_by": "QA Manager", "approval_note": "Verified"})
        assert app_resp.status_code == 200
        assert app_resp.json()["status"] == "approved"

        csv_resp = client.get(f"/api/campaign/{cid}/export/csv")
        assert csv_resp.status_code == 200
        assert "creator_id" in csv_resp.text

        pdf_resp = client.get(f"/api/campaign/{cid}/export/pdf")
        assert pdf_resp.status_code == 200
        assert pdf_resp.content[:4] == b"%PDF"

        # 10. Reload app (fresh TestClient lifespan) to verify persistence & restore original v1 revision
        assert client.get(f"/api/campaign/{cid}").status_code == 200

    with TestClient(app) as client_reloaded:
        detail_cmp = client_reloaded.get(f"/api/campaign/{cid}")
        assert detail_cmp.status_code == 200
        revs = detail_cmp.json()["revisions"]
        # v1 initial + 4 NL recalculations = 5 revisions
        assert len(revs) == 5
        assert revs[0]["revision_number"] == 5
        assert revs[-1]["revision_number"] == 1
        assert revs[0]["revision_id"].startswith("REV-")
        assert revs[0]["manager_instruction"]

        # Restore original v1 snapshot cleanly as Revision v6
        v1_rev_id = revs[-1]["revision_id"]
        restore_resp = client_reloaded.post(f"/api/campaign/{cid}/restore/{v1_rev_id}")
        assert restore_resp.status_code == 200
        r_data = restore_resp.json()
        assert r_data["updated_plan"]["revision_number"] == 6
        assert r_data["updated_plan"]["total_budget_inr"] == 1_000_000

        after_restore = client_reloaded.get(f"/api/campaign/{cid}")
        assert after_restore.status_code == 200
        assert len(after_restore.json()["revisions"]) == 6

        # Creators, trends, agents, model eval, settings & cleanup delete
        first_cid = plan["selected_creators"][0]["creator_id"]
        assert client_reloaded.get("/api/creators?niche=Skincare+%26+Beauty&limit=10").status_code == 200
        assert client_reloaded.get(f"/api/creators/{first_cid}").status_code == 200
        assert client_reloaded.get("/api/trends").status_code == 200
        assert client_reloaded.post("/api/agents/trend-scout", json={"topics": ["Skincare & Beauty"]}).status_code == 200
        assert client_reloaded.post("/api/agents/influencer-intel", json={"limit": 5}).status_code == 200
        assert client_reloaded.post("/api/agents/campaign-auditor", json={"limit": 5}).status_code == 200
        assert client_reloaded.get("/api/model/evaluation").status_code == 200
        assert client_reloaded.get("/api/campaign/history").status_code == 200
        assert client_reloaded.post("/api/campaign/analyze", json={"prompt": "hi"}).status_code == 422
        assert client_reloaded.get("/api/creators/CR-NONEXISTENT-9999").status_code == 404
        assert client_reloaded.get("/api/campaign/CMP-NONEXISTENT").status_code == 404

        s_upd = client_reloaded.post("/api/settings", json={"default_max_creator_share_pct": 30.0})
        assert s_upd.status_code == 200
        assert s_upd.json()["default_max_creator_share_pct"] == 30.0
        client_reloaded.post("/api/settings", json={"default_max_creator_share_pct": 35.0})

        del_res = client_reloaded.delete(f"/api/campaign/{cid}")
        assert del_res.status_code == 200
        assert client_reloaded.get(f"/api/campaign/{cid}").status_code == 404
