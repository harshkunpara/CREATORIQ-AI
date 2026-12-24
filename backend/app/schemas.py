"""Strict Pydantic v2 request and response schemas for CREATORIQ AI."""

from __future__ import annotations

import re
from typing import Any, Literal, Optional
from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator


ObjectiveType = Literal["engagement", "reach", "balanced"]
RiskLabel = Literal["LOW_RISK", "ELEVATED_RISK_SIGNAL", "HIGH_RISK_SIGNAL", "INSUFFICIENT_EVIDENCE"]
UncertaintyTier = Literal["Low", "Moderate", "High"]
DataQualityTier = Literal["Rich History (10+ posts)", "Moderate History (5-9 posts)", "Limited History (<5 posts)"]
RecommendationStrength = Literal["Primary Pick", "Balanced Option", "Conditional Watchlist", "Rejected"]
RejectionCategory = Literal["performance", "budget", "risk", "insufficient_evidence"]
GeminiModelOption = Literal["gemini-helium", "gemini-4-neon", "gemini-4-carbon"]
RegionOption = Literal["IN", "US", "GB"]

_ID_RE = re.compile(r"^[A-Za-z0-9_-]{3,64}$")


def _clean_prompt(value: str) -> str:
    cleaned = re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f]", "", value).strip()
    if len(cleaned) < 8:
        raise ValueError("Campaign prompt must contain at least 8 non-whitespace characters.")
    return cleaned


def _clean_instruction(value: str) -> str:
    cleaned = re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f]", "", value).strip()
    if len(cleaned) < 3:
        raise ValueError("Revision instruction must contain at least 3 non-whitespace characters.")
    return cleaned


class CampaignAnalyzeRequest(BaseModel):
    prompt: str = Field(..., min_length=8, max_length=3000, description="Natural-language campaign objective")
    budget_inr_override: Optional[int] = Field(default=None, ge=10_000, le=500_000_000)

    @field_validator("prompt")
    @classmethod
    def validate_prompt(cls, v: str) -> str:
        return _clean_prompt(v)


class ExtractedCampaignConstraints(BaseModel):
    campaign_title: str
    product_category: str
    target_audience: str
    age_group: str
    region_focus: str
    budget_inr: int = Field(ge=10_000)
    budget_explicitly_provided: bool
    objective_type: ObjectiveType
    relevant_niches: list[str]
    extracted_keywords: list[str]
    desired_creator_tiers: list[str]
    clarification_needed: bool = False
    clarification_questions: list[str] = Field(default_factory=list)
    llm_mode: str


class AgentActivityTrace(BaseModel):
    agent_name: str
    role: str
    status: Literal["completed", "flagged_conflict"]
    duration_ms: int
    summary: str
    key_signals: list[str]


class FeatureContribution(BaseModel):
    feature: str
    label: str
    impact_direction: Literal["positive", "negative", "neutral"]
    magnitude_pct: float
    evidence_detail: str


class CreatorPostPoint(BaseModel):
    post_id: str
    publish_dt: str
    niche: str
    views: int
    likes: int
    comment_count: int
    engagement_rate: float


class CreatorRecommendationItem(BaseModel):
    creator_id: str
    display_label: str
    region: str
    primary_category: str
    primary_niche: str
    tier: str
    post_count: int
    estimated_followers: int
    follower_source: str
    deliverables: int = 1
    unit_cost_inr: int
    allocated_inr: int
    budget_share_pct: float
    cost_basis_note: str

    # ML Predictions & Intervals
    predicted_views_median: int
    predicted_views_low80: int
    predicted_views_high80: int
    predicted_engagements_median: int
    predicted_engagements_low80: int
    predicted_engagements_high80: int
    predicted_engagement_rate_pct: float

    # Uncertainty & Explainability (never arbitrary confidence %)
    model_confidence_tier: UncertaintyTier
    data_quality_tier: DataQualityTier
    recommendation_strength: RecommendationStrength
    niche_alignment_score: float
    trend_momentum_label: str

    # Auditor Risk Signals (non-accusatory)
    auditor_risk_label: RiskLabel
    auditor_consistency_score: int
    auditor_risk_signals: list[str]

    # Deep explanations
    selection_reasoning: str
    objective_contribution_note: str = ""
    influencing_agents: list[str]
    top_feature_attributions: list[FeatureContribution]
    what_could_go_wrong: list[str]


class RejectedAlternative(BaseModel):
    creator_id: str
    display_label: str
    primary_niche: str
    tier: str
    estimated_followers: int
    unit_cost_inr: int
    predicted_views_median: int
    auditor_risk_label: RiskLabel
    rejection_category: RejectionCategory = "budget"
    can_manually_reconsider: bool = True
    reconsideration_note: str = ""
    rejection_reason: str
    arbitration_note: str


class AgentConflictResolution(BaseModel):
    creator_id: str
    trend_signal: str
    intel_signal: str
    auditor_signal: str
    final_resolution: str
    impact_on_plan: str


class BaselineComparisonSummary(BaseModel):
    strategy_name: str
    selected_creators: int
    total_spend_inr: int
    expected_views: int
    expected_authentic_engagements: int
    risk_flagged_creators: int


class DecisionSummary(BaseModel):
    recommended_decision_headline: str
    trend_scout_verdict: str
    influencer_intel_verdict: str
    campaign_auditor_verdict: str
    uncertainty_statement: str
    key_tradeoffs: list[str]
    risks_and_limitations: list[str]


class CampaignPlan(BaseModel):
    campaign_id: Optional[str] = None
    revision_number: int = 1
    status: Literal["draft", "approved", "archived"] = "draft"
    created_at: str
    constraints: ExtractedCampaignConstraints
    agent_traces: list[AgentActivityTrace]
    selected_creators: list[CreatorRecommendationItem]
    rejected_alternatives: list[RejectedAlternative]
    conflict_resolutions: list[AgentConflictResolution]

    # Portfolio Outcomes
    total_budget_inr: int
    total_allocated_inr: int
    remaining_budget_inr: int
    budget_utilization_pct: float
    max_single_creator_share_pct: float
    expected_views_median: int
    expected_views_low80: int
    expected_views_high80: int
    expected_engagements_median: int
    expected_engagements_low80: int
    expected_engagements_high80: int
    avg_authentic_consistency_score: float

    # Preserved constraint state across revisions
    applied_excluded_creator_ids: list[str] = Field(default_factory=list)
    applied_pinned_creator_ids: list[str] = Field(default_factory=list)
    applied_deliverable_overrides: dict[str, int] = Field(default_factory=dict)
    applied_max_creator_share_pct: float = 35.0
    applied_risk_tolerance: Literal["strict", "moderate", "permissive"] = "moderate"
    decision_summary: Optional[DecisionSummary] = None

    # Trade-off & Baseline Comparison
    vs_most_followed_baseline: BaselineComparisonSummary
    creatoriq_portfolio_summary: BaselineComparisonSummary
    authentic_engagement_lift_vs_most_followed_pct: float
    executive_summary: str
    optimization_tradeoffs: list[str]
    commercial_pricing_disclaimer: str


class CampaignGenerateRequest(BaseModel):
    prompt: str = Field(..., min_length=8, max_length=3000)
    budget_inr: Optional[int] = Field(default=None, ge=25_000, le=100_000_000)
    objective_type: Optional[ObjectiveType] = None
    max_creator_share_pct: float = Field(default=35.0, ge=15.0, le=100.0)
    risk_tolerance: Literal["strict", "moderate", "permissive"] = "moderate"
    preferred_regions: list[RegionOption] = Field(default_factory=lambda: ["IN", "US", "GB"], min_length=1, max_length=3)

    @field_validator("prompt")
    @classmethod
    def validate_prompt(cls, v: str) -> str:
        return _clean_prompt(v)


class CampaignRecalculateRequest(BaseModel):
    campaign_id: Optional[str] = Field(default=None, min_length=3, max_length=64)
    base_plan: Optional[CampaignPlan] = None
    new_budget_inr: int = Field(..., ge=25_000, le=100_000_000)
    objective_type: Optional[ObjectiveType] = None
    max_creator_share_pct: float = Field(default=35.0, ge=15.0, le=100.0)
    risk_tolerance: Literal["strict", "moderate", "permissive"] = "moderate"
    pinned_creator_ids: list[str] = Field(default_factory=list, max_length=50)
    excluded_creator_ids: list[str] = Field(default_factory=list, max_length=50)
    deliverable_overrides: dict[str, Literal[1, 2]] = Field(default_factory=dict, max_length=50)
    priority_niches: Optional[list[str]] = Field(default=None, max_length=6)
    reset_exclusions: bool = False
    manager_instruction: str = Field(default="Manual constraint adjustment", max_length=1000)

    @field_validator("campaign_id")
    @classmethod
    def validate_campaign_id(cls, v: Optional[str]) -> Optional[str]:
        if v is not None and not _ID_RE.match(v):
            raise ValueError("Invalid campaign_id format.")
        return v

    @field_validator("pinned_creator_ids", "excluded_creator_ids")
    @classmethod
    def validate_creator_id_list(cls, items: list[str]) -> list[str]:
        for cid in items:
            if not _ID_RE.match(cid):
                raise ValueError(f"Invalid creator_id format: '{cid}'.")
        return items

    @field_validator("deliverable_overrides")
    @classmethod
    def validate_deliverable_overrides(cls, mapping: dict[str, Literal[1, 2]]) -> dict[str, Literal[1, 2]]:
        for cid in mapping:
            if not _ID_RE.match(cid):
                raise ValueError(f"Invalid creator_id in deliverable_overrides: '{cid}'.")
        return mapping

    @field_validator("manager_instruction")
    @classmethod
    def validate_instruction(cls, v: str) -> str:
        return re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f]", "", v).strip()[:1000] or "Manual constraint adjustment"

    @model_validator(mode="after")
    def validate_pin_exclude_disjoint(self) -> "CampaignRecalculateRequest":
        overlap = set(self.pinned_creator_ids) & set(self.excluded_creator_ids)
        if overlap:
            raise ValueError("A creator cannot be both pinned and excluded in the same recalculation.")
        return self


class CreatorAllocationSnapshot(BaseModel):
    creator_id: str
    display_label: str = ""
    primary_niche: str = ""
    tier: str = ""
    deliverables: int = 1
    allocated_inr: int = 0
    budget_share_pct: float = 0.0
    predicted_views_median: int = 0
    predicted_engagements_median: int = 0


class PlanDiffSummary(BaseModel):
    previous_budget_inr: int
    new_budget_inr: int
    budget_delta_inr: int
    previous_allocated_inr: int
    new_allocated_inr: int
    previous_views_median: int = 0
    new_views_median: int = 0
    views_delta_median: int
    previous_engagements_median: int = 0
    new_engagements_median: int = 0
    engagements_delta_median: int
    added_creators: list[str]
    removed_creators: list[str]
    retained_creators: list[str]
    previous_allocations: list[CreatorAllocationSnapshot] = Field(default_factory=list)
    new_allocations: list[CreatorAllocationSnapshot] = Field(default_factory=list)
    tradeoff_notes: list[str]


class CampaignRecalculateResponse(BaseModel):
    updated_plan: CampaignPlan
    diff: PlanDiffSummary
    revision_id: Optional[str] = None


class CampaignNLReviseRequest(BaseModel):
    campaign_id: Optional[str] = Field(default=None, min_length=3, max_length=64)
    base_plan: Optional[CampaignPlan] = None
    instruction: str = Field(..., min_length=3, max_length=1500)

    @field_validator("campaign_id")
    @classmethod
    def validate_campaign_id(cls, v: Optional[str]) -> Optional[str]:
        if v is not None and not _ID_RE.match(v):
            raise ValueError("Invalid campaign_id format.")
        return v

    @field_validator("instruction")
    @classmethod
    def validate_nl_instruction(cls, v: str) -> str:
        return _clean_instruction(v)


class CampaignNLReviseResponse(BaseModel):
    action_type: Literal["recalculate", "explain", "clarification_needed"]
    interpretation_summary: str
    llm_mode: str
    clarification_needed: bool = False
    clarification_questions: list[str] = Field(default_factory=list)
    answer_text: Optional[str] = None
    parsed_changes: dict[str, Any] = Field(default_factory=dict)
    recalculate_result: Optional[CampaignRecalculateResponse] = None


class CampaignApproveRequest(BaseModel):
    approved_by: str = Field(default="Brand Campaign Manager", min_length=2, max_length=120)
    approval_note: str = Field(default="", max_length=500)

    @field_validator("approved_by")
    @classmethod
    def validate_approver(cls, v: str) -> str:
        cleaned = re.sub(r"[\x00-\x1f]", "", v).strip()
        if len(cleaned) < 2:
            raise ValueError("approved_by must contain at least 2 characters.")
        return cleaned

    @field_validator("approval_note")
    @classmethod
    def validate_note(cls, v: str) -> str:
        return re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f]", "", v).strip()


class TrendScoutRequest(BaseModel):
    topics: list[str] = Field(default_factory=list, max_length=20)
    horizon_weeks: int = Field(default=8, ge=4, le=16)

    @field_validator("topics")
    @classmethod
    def validate_topics(cls, items: list[str]) -> list[str]:
        return [x.strip()[:64] for x in items if x.strip()]


class InfluencerIntelRequest(BaseModel):
    creator_ids: list[str] = Field(default_factory=list, max_length=50)
    niche_filter: Optional[str] = Field(default=None, max_length=64)
    limit: int = Field(default=15, ge=1, le=50)

    @field_validator("creator_ids")
    @classmethod
    def validate_creator_ids(cls, items: list[str]) -> list[str]:
        for cid in items:
            if not _ID_RE.match(cid):
                raise ValueError(f"Invalid creator_id format: '{cid}'.")
        return items


class CampaignAuditorRequest(BaseModel):
    creator_ids: list[str] = Field(default_factory=list, max_length=100)
    niche_filter: Optional[str] = Field(default=None, max_length=64)
    limit: int = Field(default=25, ge=1, le=100)

    @field_validator("creator_ids")
    @classmethod
    def validate_creator_ids(cls, items: list[str]) -> list[str]:
        for cid in items:
            if not _ID_RE.match(cid):
                raise ValueError(f"Invalid creator_id format: '{cid}'.")
        return items


class SettingsUpdateRequest(BaseModel):
    """Non-secret operational defaults only; API keys must be set via env or per-request X-Gemini-Api-Key header."""

    model_config = ConfigDict(extra="forbid")

    gemini_model: Optional[GeminiModelOption] = None
    default_max_creator_share_pct: Optional[float] = Field(default=None, ge=15.0, le=100.0)
    default_risk_tolerance: Optional[Literal["strict", "moderate", "permissive"]] = None
