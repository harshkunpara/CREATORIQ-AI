export type ObjectiveType = "engagement" | "reach" | "balanced";
export type RiskLabel = "LOW_RISK" | "ELEVATED_RISK_SIGNAL" | "HIGH_RISK_SIGNAL" | "INSUFFICIENT_EVIDENCE";
export type UncertaintyTier = "Low" | "Moderate" | "High";
export type DataQualityTier = "Rich History (10+ posts)" | "Moderate History (5-9 posts)" | "Limited History (<5 posts)";
export type RecommendationStrength = "Primary Pick" | "Balanced Option" | "Conditional Watchlist" | "Rejected";
export type RejectionCategory = "performance" | "budget" | "risk" | "insufficient_evidence";

export interface ExtractedCampaignConstraints {
  campaign_title: string;
  product_category: string;
  target_audience: string;
  age_group: string;
  region_focus: string;
  budget_inr: number;
  budget_explicitly_provided: boolean;
  objective_type: ObjectiveType;
  relevant_niches: string[];
  extracted_keywords: string[];
  desired_creator_tiers: string[];
  clarification_needed: boolean;
  clarification_questions: string[];
  llm_mode: string;
}

export interface AgentActivityTrace {
  agent_name: string;
  role: string;
  status: "completed" | "flagged_conflict";
  duration_ms: number;
  summary: string;
  key_signals: string[];
}

export interface FeatureContribution {
  feature: string;
  label: string;
  impact_direction: "positive" | "negative" | "neutral";
  magnitude_pct: number;
  evidence_detail: string;
}

export interface CreatorRecommendationItem {
  creator_id: string;
  display_label: string;
  region: string;
  primary_category: string;
  primary_niche: string;
  tier: string;
  post_count: number;
  estimated_followers: number;
  follower_source: string;
  deliverables: number;
  unit_cost_inr: number;
  allocated_inr: number;
  budget_share_pct: number;
  cost_basis_note: string;
  predicted_views_median: number;
  predicted_views_low80: number;
  predicted_views_high80: number;
  predicted_engagements_median: number;
  predicted_engagements_low80: number;
  predicted_engagements_high80: number;
  predicted_engagement_rate_pct: number;
  model_confidence_tier: UncertaintyTier;
  data_quality_tier: DataQualityTier;
  recommendation_strength: RecommendationStrength;
  niche_alignment_score: number;
  trend_momentum_label: string;
  auditor_risk_label: RiskLabel;
  auditor_consistency_score: number;
  auditor_risk_signals: string[];
  selection_reasoning: string;
  objective_contribution_note?: string;
  influencing_agents: string[];
  top_feature_attributions: FeatureContribution[];
  what_could_go_wrong: string[];
}

export interface RejectedAlternative {
  creator_id: string;
  display_label: string;
  primary_niche: string;
  tier: string;
  estimated_followers: number;
  unit_cost_inr: number;
  predicted_views_median: number;
  auditor_risk_label: RiskLabel;
  rejection_category?: RejectionCategory;
  can_manually_reconsider?: boolean;
  reconsideration_note?: string;
  rejection_reason: string;
  arbitration_note: string;
}

export interface AgentConflictResolution {
  creator_id: string;
  trend_signal: string;
  intel_signal: string;
  auditor_signal: string;
  final_resolution: string;
  impact_on_plan: string;
}

export interface BaselineComparisonSummary {
  strategy_name: string;
  selected_creators: number;
  total_spend_inr: number;
  expected_views: number;
  expected_authentic_engagements: number;
  risk_flagged_creators: number;
}

export interface DecisionSummary {
  recommended_decision_headline: string;
  trend_scout_verdict: string;
  influencer_intel_verdict: string;
  campaign_auditor_verdict: string;
  uncertainty_statement: string;
  key_tradeoffs: string[];
  risks_and_limitations: string[];
}

export interface CampaignPlan {
  campaign_id: string | null;
  revision_number: number;
  status: "draft" | "approved" | "archived";
  created_at: string;
  constraints: ExtractedCampaignConstraints;
  agent_traces: AgentActivityTrace[];
  selected_creators: CreatorRecommendationItem[];
  rejected_alternatives: RejectedAlternative[];
  conflict_resolutions: AgentConflictResolution[];
  total_budget_inr: number;
  total_allocated_inr: number;
  remaining_budget_inr: number;
  budget_utilization_pct: number;
  max_single_creator_share_pct: number;
  expected_views_median: number;
  expected_views_low80: number;
  expected_views_high80: number;
  expected_engagements_median: number;
  expected_engagements_low80: number;
  expected_engagements_high80: number;
  avg_authentic_consistency_score: number;
  applied_excluded_creator_ids?: string[];
  applied_pinned_creator_ids?: string[];
  applied_deliverable_overrides?: Record<string, number>;
  applied_max_creator_share_pct?: number;
  applied_risk_tolerance?: "strict" | "moderate" | "permissive";
  decision_summary?: DecisionSummary | null;
  vs_most_followed_baseline: BaselineComparisonSummary;
  creatoriq_portfolio_summary: BaselineComparisonSummary;
  authentic_engagement_lift_vs_most_followed_pct: number;
  executive_summary: string;
  optimization_tradeoffs: string[];
  commercial_pricing_disclaimer: string;
}

export interface CreatorAllocationSnapshot {
  creator_id: string;
  display_label: string;
  primary_niche: string;
  tier: string;
  deliverables: number;
  allocated_inr: number;
  budget_share_pct: number;
  predicted_views_median: number;
  predicted_engagements_median: number;
}

export interface PlanDiffSummary {
  previous_budget_inr: number;
  new_budget_inr: number;
  budget_delta_inr: number;
  previous_allocated_inr: number;
  new_allocated_inr: number;
  previous_views_median?: number;
  new_views_median?: number;
  views_delta_median: number;
  previous_engagements_median?: number;
  new_engagements_median?: number;
  engagements_delta_median: number;
  added_creators: string[];
  removed_creators: string[];
  retained_creators: string[];
  previous_allocations?: CreatorAllocationSnapshot[];
  new_allocations?: CreatorAllocationSnapshot[];
  tradeoff_notes: string[];
}

export interface CampaignRecalculateResponse {
  updated_plan: CampaignPlan;
  diff: PlanDiffSummary;
  revision_id?: string | null;
}

export interface CampaignNLReviseResponse {
  action_type: "recalculate" | "explain" | "clarification_needed";
  interpretation_summary: string;
  llm_mode: string;
  clarification_needed: boolean;
  clarification_questions: string[];
  answer_text?: string | null;
  parsed_changes: Record<string, unknown>;
  recalculate_result?: CampaignRecalculateResponse | null;
}

export interface CampaignRevisionRecord {
  revision_id: string;
  campaign_id: string;
  revision_number: number;
  manager_instruction: string;
  previous_budget_inr: number;
  new_budget_inr: number;
  change_summary: PlanDiffSummary;
  created_at: string;
}

export interface CampaignDetailResponse {
  id: string;
  title: string;
  objective_text: string;
  objective_type: ObjectiveType;
  target_audience: string;
  budget_inr: number;
  allocated_inr: number;
  status: string;
  llm_mode: string;
  revision_number: number;
  approved_by: string | null;
  approval_note: string | null;
  created_at: string;
  updated_at: string;
  plan: CampaignPlan;
  revisions: CampaignRevisionRecord[];
}

export interface CreatorDirectoryItem {
  creator_id: string;
  display_label: string;
  region: string;
  primary_category: string;
  primary_niche: string;
  tier: string;
  post_count: number;
  estimated_followers: number;
  follower_source: string;
  estimated_cost_inr: number;
  cost_basis_note: string;
  predicted_views_median: number;
  predicted_views_low80: number;
  predicted_views_high80: number;
  predicted_engagements_median: number;
  predicted_engagement_rate_pct: number;
  auditor_risk_label: RiskLabel;
  auditor_consistency_score: number;
}

export interface CreatorDetailResponse extends CreatorDirectoryItem {
  median_views_historical: number;
  mean_views_historical: number;
  views_cv: number;
  predicted_engagements_median: number;
  predicted_engagements_low80: number;
  predicted_engagements_high80: number;
  model_confidence_tier: UncertaintyTier;
  data_quality_tier: DataQualityTier;
  top_feature_attributions: FeatureContribution[];
  what_could_go_wrong: string[];
  auditor_anomaly_score: number;
  auditor_risk_signals: string[];
  topic_keywords: string[];
  post_history: Array<{
    post_id: string;
    publish_dt: string;
    niche: string;
    views: number;
    likes: number;
    comment_count: number;
    engagement_rate: number;
  }>;
}

export interface TrendNicheItem {
  niche: string;
  direction: "Emerging" | "Rising" | "Stable" | "Declining";
  confidence_tier: "High" | "Moderate" | "Low";
  is_campaign_match: boolean;
  total_posts: number;
  months_observed: number;
  current_engagement_rate_pct: number;
  forecast_engagement_rate_pct: number;
  historical_eng_growth_pct: number;
  historical_volume_growth_pct: number;
  india_qoq_growth_pct: number;
  india_market_share_pct: number;
  composite_momentum_score: number;
  holt_fit_error_ratio: number;
  explanation: string;
  series: Array<{
    period: string;
    kind: "historical" | "forecast";
    engagement_rate_pct: number;
    median_views: number;
    post_volume: number | null;
  }>;
}

export interface TrendsResponse {
  source_attribution: string;
  horizon_weeks: number;
  emerging_opportunities: string[];
  declining_or_soft_topics: string[];
  regional_india_growth_qoq_pct: Record<string, number>;
  niches: TrendNicheItem[];
}

export interface AuditRecord {
  creator_id: string;
  display_label: string;
  primary_niche: string;
  region: string;
  tier: string;
  post_count: number;
  median_views: number;
  median_engagement_rate_pct: number;
  views_cv: number;
  max_to_median_ratio: number;
  auditor_anomaly_score: number;
  auditor_risk_label: RiskLabel;
  consistency_score: number;
  eng_rate_peer_z: number;
  comment_like_peer_z: number;
  signals: string[];
}

export interface AuditorResponse {
  disclaimer: string;
  summary_counts: Record<string, number>;
  records: AuditRecord[];
}

export interface CampaignHistorySummary {
  id: string;
  title: string;
  objective_text: string;
  objective_type: ObjectiveType;
  target_audience: string;
  budget_inr: number;
  allocated_inr: number;
  status: string;
  llm_mode: string;
  revision_number: number;
  approved_by: string | null;
  created_at: string;
  updated_at: string;
  expected_views_median: number;
  expected_engagements_median: number;
  selected_creator_count: number;
}

export interface AppSettings {
  llm_configured: boolean;
  key_source?: "request_header" | "server_env" | "none";
  llm_mode: string;
  gemini_model: string;
  default_max_creator_share_pct: number;
  default_risk_tolerance: "strict" | "moderate" | "permissive";
}
