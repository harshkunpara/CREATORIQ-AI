"""End-to-end FastAPI API integration tests using TestClient (with lifespan)."""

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

        # 3. Generate multi-agent campaign plan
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
        assert plan["total_budget_inr"] == 1_000_000
        assert plan["total_allocated_inr"] <= 1_000_000
        assert len(plan["selected_creators"]) >= 3
        assert len(plan["agent_traces"]) == 3

        # 4. Recalculate at ₹6,00,000
        rec = client.post(
            "/api/campaign/recalculate",
            json={
                "campaign_id": cid,
                "new_budget_inr": 600_000,
                "max_creator_share_pct": 35.0,
            },
        )
        assert rec.status_code == 200
        rec_data = rec.json()
        assert rec_data["updated_plan"]["total_budget_inr"] == 600_000
        assert rec_data["updated_plan"]["total_allocated_inr"] <= 600_000
        assert rec_data["diff"]["budget_delta_inr"] == -400_000

        # 5. Approve plan
        app_resp = client.post(f"/api/campaign/{cid}/approve", json={"approved_by": "QA Manager", "approval_note": "Verified"})
        assert app_resp.status_code == 200
        assert app_resp.json()["status"] == "approved"

        # 6. Export CSV & PDF
        csv_resp = client.get(f"/api/campaign/{cid}/export/csv")
        assert csv_resp.status_code == 200
        assert "creator_id" in csv_resp.text

        pdf_resp = client.get(f"/api/campaign/{cid}/export/pdf")
        assert pdf_resp.status_code == 200
        assert pdf_resp.content[:4] == b"%PDF"

        # 7. Check creators, trends, agents, settings, and model evaluation
        creators_res = client.get("/api/creators?niche=Skincare+%26+Beauty&limit=10")
        assert creators_res.status_code == 200
        assert creators_res.json()["total"] > 50

        first_cid = plan["selected_creators"][0]["creator_id"]
        detail_res = client.get(f"/api/creators/{first_cid}")
        assert detail_res.status_code == 200
        assert len(detail_res.json()["top_feature_attributions"]) >= 3

        assert client.get("/api/trends").status_code == 200
        assert client.post("/api/agents/trend-scout", json={"topics": ["Skincare & Beauty"]}).status_code == 200
        assert client.post("/api/agents/influencer-intel", json={"limit": 5}).status_code == 200
        assert client.post("/api/agents/campaign-auditor", json={"limit": 5}).status_code == 200
        assert client.get("/api/model/evaluation").status_code == 200
        assert client.get("/api/campaign/history").status_code == 200

        # 8. Deliverable override & exclusion recalculation preserves hard budget cap
        second_cid = plan["selected_creators"][1]["creator_id"]
        rec2 = client.post(
            "/api/campaign/recalculate",
            json={
                "campaign_id": cid,
                "new_budget_inr": 850_000,
                "max_creator_share_pct": 35.0,
                "excluded_creator_ids": [second_cid],
                "deliverable_overrides": {first_cid: 2},
            },
        )
        assert rec2.status_code == 200
        assert rec2.json()["updated_plan"]["total_allocated_inr"] <= 850_000
        new_ids = {c["creator_id"] for c in rec2.json()["updated_plan"]["selected_creators"]}
        assert second_cid not in new_ids

        # Verify revisions trail persisted & returned accurately
        detail_cmp = client.get(f"/api/campaign/{cid}")
        assert detail_cmp.status_code == 200
        assert len(detail_cmp.json()["revisions"]) == 2
        assert detail_cmp.json()["revisions"][0]["revision_number"] == 3

        # 9. Input validation & 404 error handling
        assert client.post("/api/campaign/analyze", json={"prompt": "hi"}).status_code == 422
        assert client.get("/api/creators/CR-NONEXISTENT-9999").status_code == 404
        assert client.get("/api/campaign/CMP-NONEXISTENT").status_code == 404

        # 10. Settings round-trip
        s_get = client.get("/api/settings")
        assert s_get.status_code == 200
        s_upd = client.post("/api/settings", json={"default_max_creator_share_pct": 30.0})
        assert s_upd.status_code == 200
        assert s_upd.json()["default_max_creator_share_pct"] == 30.0
        client.post("/api/settings", json={"default_max_creator_share_pct": 35.0})

        # 11. Delete disposable campaign & verify cascade cleanup
        gen_tmp = client.post(
            "/api/campaign/generate-plan",
            json={"prompt": "Temporary campaign to verify delete endpoint with 5 lakh budget."},
        )
        assert gen_tmp.status_code == 200
        tmp_cid = gen_tmp.json()["campaign_id"]
        del_res = client.delete(f"/api/campaign/{tmp_cid}")
        assert del_res.status_code == 200
        assert client.get(f"/api/campaign/{tmp_cid}").status_code == 404
