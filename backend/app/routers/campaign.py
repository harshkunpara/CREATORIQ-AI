"""Campaign NLU, planning, recalculation, approval, history, and export routers."""

from __future__ import annotations

from fastapi import APIRouter, Header, HTTPException, Path, Query, Request, Response

from backend.app.schemas import (
    CampaignAnalyzeRequest,
    CampaignApproveRequest,
    CampaignGenerateRequest,
    CampaignPlan,
    CampaignRecalculateRequest,
    CampaignRecalculateResponse,
    ExtractedCampaignConstraints,
)
from backend.app.services.nlu import analyze_campaign_prompt
from backend.app.services.report_export import generate_campaign_csv, generate_campaign_pdf

router = APIRouter(prefix="/api/campaign", tags=["campaign"])

CampaignIdPath = Path(..., min_length=3, max_length=64, pattern=r"^[A-Za-z0-9_-]+$")


@router.post("/analyze", response_model=ExtractedCampaignConstraints)
def analyze_campaign(
    req: CampaignAnalyzeRequest,
    x_gemini_api_key: str | None = Header(default=None, max_length=256),
) -> ExtractedCampaignConstraints:
    return analyze_campaign_prompt(
        req.prompt,
        budget_override=req.budget_inr_override,
        api_key_override=x_gemini_api_key,
    )


@router.post("/generate-plan", response_model=CampaignPlan)
def generate_campaign_plan(
    req: CampaignGenerateRequest,
    request: Request,
    x_gemini_api_key: str | None = Header(default=None, max_length=256),
) -> CampaignPlan:
    orchestrator = request.app.state.orchestrator
    repo = request.app.state.repo

    plan = orchestrator.generate_plan(
        prompt=req.prompt,
        budget_inr=req.budget_inr,
        objective_type=req.objective_type,
        max_creator_share_pct=req.max_creator_share_pct,
        risk_tolerance=req.risk_tolerance,
        preferred_regions=list(req.preferred_regions),
        api_key_override=x_gemini_api_key,
    )
    plan_dict = plan.model_dump()
    cid = repo.save_campaign(plan_dict, req.prompt)
    plan.campaign_id = cid
    return plan


@router.post("/recalculate", response_model=CampaignRecalculateResponse)
def recalculate_campaign(
    req: CampaignRecalculateRequest,
    request: Request,
    x_gemini_api_key: str | None = Header(default=None, max_length=256),
) -> CampaignRecalculateResponse:
    orchestrator = request.app.state.orchestrator
    repo = request.app.state.repo

    prev_plan: CampaignPlan | None = None
    prompt_text = ""
    if req.campaign_id:
        record = repo.get_campaign(req.campaign_id)
        if record:
            prev_plan = CampaignPlan.model_validate(record["plan"])
            prompt_text = record["objective_text"]
    if prev_plan is None and req.base_plan is not None:
        prev_plan = req.base_plan
        prompt_text = req.base_plan.constraints.campaign_title
    if prev_plan is None:
        raise HTTPException(status_code=404, detail="Campaign not found for recalculation; provide campaign_id or base_plan.")

    result = orchestrator.recalculate_plan(prev_plan, req, api_key_override=x_gemini_api_key)
    if result.updated_plan.campaign_id:
        updated_dict = result.updated_plan.model_dump()
        repo.save_campaign(updated_dict, prompt_text or result.updated_plan.constraints.campaign_title)
        repo.add_revision(
            campaign_id=result.updated_plan.campaign_id,
            revision_number=result.updated_plan.revision_number,
            prev_budget=result.diff.previous_budget_inr,
            new_budget=result.diff.new_budget_inr,
            diff=result.diff.model_dump(),
            plan=updated_dict,
        )
    return result


@router.get("/history")
def get_campaign_history(
    request: Request,
    limit: int = Query(default=30, ge=1, le=100),
) -> dict:
    repo = request.app.state.repo
    items = repo.list_campaigns(limit=limit)
    return {"campaigns": items, "count": len(items)}


@router.get("/{campaign_id}")
def get_campaign_detail(
    request: Request,
    campaign_id: str = CampaignIdPath,
) -> dict:
    repo = request.app.state.repo
    item = repo.get_campaign(campaign_id)
    if not item:
        raise HTTPException(status_code=404, detail=f"Campaign '{campaign_id}' not found.")
    return item


@router.post("/{campaign_id}/approve")
def approve_campaign(
    req: CampaignApproveRequest,
    request: Request,
    campaign_id: str = CampaignIdPath,
) -> dict:
    repo = request.app.state.repo
    updated = repo.approve_campaign(campaign_id, req.approved_by, req.approval_note)
    if not updated:
        raise HTTPException(status_code=404, detail=f"Campaign '{campaign_id}' not found.")
    return updated


@router.delete("/{campaign_id}")
def delete_campaign(
    request: Request,
    campaign_id: str = CampaignIdPath,
) -> dict:
    repo = request.app.state.repo
    deleted = repo.delete_campaign(campaign_id)
    if not deleted:
        raise HTTPException(status_code=404, detail=f"Campaign '{campaign_id}' not found.")
    return {"status": "deleted", "campaign_id": campaign_id}


@router.get("/{campaign_id}/export/csv")
def export_campaign_csv(
    request: Request,
    campaign_id: str = CampaignIdPath,
) -> Response:
    repo = request.app.state.repo
    item = repo.get_campaign(campaign_id)
    if not item:
        raise HTTPException(status_code=404, detail=f"Campaign '{campaign_id}' not found.")
    csv_bytes = generate_campaign_csv(item["plan"])
    return Response(
        content=csv_bytes,
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="creatoriq_{campaign_id}.csv"'},
    )


@router.get("/{campaign_id}/export/pdf")
def export_campaign_pdf(
    request: Request,
    campaign_id: str = CampaignIdPath,
) -> Response:
    repo = request.app.state.repo
    item = repo.get_campaign(campaign_id)
    if not item:
        raise HTTPException(status_code=404, detail=f"Campaign '{campaign_id}' not found.")
    pdf_bytes = generate_campaign_pdf(item["plan"])
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="creatoriq_{campaign_id}.pdf"'},
    )
