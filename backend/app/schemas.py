"""Strict Pydantic v2 request and response schemas for CREATORIQ AI."""

from __future__ import annotations

from typing import Any, Literal, Optional
from pydantic import BaseModel, Field


ObjectiveType = Literal["engagement", "reach", "balanced"]
RiskLabel = Literal["LOW_RISK", "ELEVATED_RISK_SIGNAL", "HIGH_RISK_SIGNAL", "INSUFFICIENT_EVIDENCE"]
UncertaintyTier = Literal["Low", "Moderate", "High"]
DataQualityTier = Literal["Rich History (10+ posts)", "Moderate History (5-9 posts)", "Limited History (<5 posts)"]
RecommendationStrength = Literal["Primary Pick", "Balanced Option", "Conditional Watchlist", "Rejected"]


class CampaignAnalyzeRequest(BaseModel):
    prompt: str = Field(..., min_length=8, max_length=3000, description="Natural-language campaign objective")
    budget_inr_override: Optional[int] = Field(default=None, ge=10_000, le=500_000_000)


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
    preferred_regions: list[str] = Field(default_factory=lambda: ["IN", "US", "GB"])


class CampaignRecalculateRequest(BaseModel):
    campaign_id: Optional[str] = None
    base_plan: Optional[CampaignPlan] = None
    new_budget_inr: int = Field(..., ge=25_000, le=100_000_000)
    objective_type: Optional[ObjectiveType] = None
    max_creator_share_pct: float = Field(default=35.0, ge=15.0, le=100.0)
    risk_tolerance: Literal["strict", "moderate", "permissive"] = "moderate"
    pinned_creator_ids: list[str] = Field(default_factory=list)
    excluded_creator_ids: list[str] = Field(default_factory=list)
    deliverable_overrides: dict[str, int] = Field(default_factory=dict)


class PlanDiffSummary(BaseModel):
    previous_budget_inr: int
    new_budget_inr: int
    budget_delta_inr: int
    previous_allocated_inr: int
    new_allocated_inr: int
    views_delta_median: int
    engagements_delta_median: int
    added_creators: list[str]
    removed_creators: list[str]
    retained_creators: list[str]
    tradeoff_notes: list[str]


class CampaignRecalculateResponse(BaseModel):
    updated_plan: CampaignPlan
    diff: PlanDiffSummary


class CampaignApproveRequest(BaseModel):
    approved_by: str = Field(default="Brand Campaign Manager", min_length=2, max_length=120)
    approval_note: str = Field(default="", max_length=500)


class TrendScoutRequest(BaseModel):
    topics: list[str] = Field(default_factory=list)
    horizon_weeks: int = Field(default=8, ge=4, le=16)


class InfluencerIntelRequest(BaseModel):
    creator_ids: list[str] = Field(default_factory=list)
    niche_filter: Optional[str] = None
    limit: int = Field(default=15, ge=1, le=50)


class CampaignAuditorRequest(BaseModel):
    creator_ids: list[str] = Field(default_factory=list)
    niche_filter: Optional[str] = None
    limit: int = Field(default=25, ge=1, le=100)


class SettingsUpdateRequest(BaseModel):
    gemini_api_key: Optional[str] = None
    gemini_model: Optional[str] = None
    default_max_creator_share_pct: Optional[float] = Field(default=None, ge=15.0, le=100.0)
    default_risk_tolerance: Optional[Literal["strict", "moderate", "permissive"]] = None
