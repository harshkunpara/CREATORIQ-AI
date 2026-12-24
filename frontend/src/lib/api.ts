import type {
  AppSettings,
  AuditorResponse,
  CampaignDetailResponse,
  CampaignHistorySummary,
  CampaignNLReviseResponse,
  CampaignPlan,
  CampaignRecalculateResponse,
  CreatorDetailResponse,
  CreatorDirectoryItem,
  ExtractedCampaignConstraints,
  ObjectiveType,
  TrendsResponse,
} from "./types";

const API_BASE = (process.env.NEXT_PUBLIC_API_BASE_URL || "http://127.0.0.1:8000").replace(/\/+$/, "");

function runtimeHeaders(): HeadersInit {
  const h: Record<string, string> = { "Content-Type": "application/json" };
  if (typeof window !== "undefined") {
    try {
      const k = sessionStorage.getItem("creatoriq_gemini_key");
      if (k && k.trim()) h["X-Gemini-Api-Key"] = k.trim();
    } catch {
      // Ignore storage failures
    }
  }
  return h;
}

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: { ...runtimeHeaders(), ...(init?.headers || {}) },
    cache: "no-store",
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`API ${res.status}: ${body || res.statusText}`);
  }
  return res.json() as Promise<T>;
}

export const api = {
  health: () =>
    apiFetch<{
      status: string;
      service: string;
      database_backend: string;
      database_status?: string;
      primary_ml_model: string;
      total_creators_loaded: number;
      total_dedup_posts: number;
    }>("/api/health"),

  analyzeCampaign: (prompt: string, budgetInrOverride?: number) =>
    apiFetch<ExtractedCampaignConstraints>("/api/campaign/analyze", {
      method: "POST",
      body: JSON.stringify({ prompt, budget_inr_override: budgetInrOverride ?? null }),
    }),

  generatePlan: (payload: {
    prompt: string;
    budget_inr?: number;
    objective_type?: ObjectiveType;
    max_creator_share_pct?: number;
    risk_tolerance?: "strict" | "moderate" | "permissive";
  }) =>
    apiFetch<CampaignPlan>("/api/campaign/generate-plan", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  recalculatePlan: (payload: {
    campaign_id?: string | null;
    base_plan?: CampaignPlan | null;
    new_budget_inr: number;
    objective_type?: ObjectiveType;
    max_creator_share_pct?: number;
    risk_tolerance?: "strict" | "moderate" | "permissive";
    pinned_creator_ids?: string[];
    excluded_creator_ids?: string[];
    deliverable_overrides?: Record<string, number>;
    priority_niches?: string[];
    reset_exclusions?: boolean;
    manager_instruction?: string;
  }) =>
    apiFetch<CampaignRecalculateResponse>("/api/campaign/recalculate", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  reviseCampaignNL: (payload: {
    campaign_id?: string | null;
    base_plan?: CampaignPlan | null;
    instruction: string;
  }) =>
    apiFetch<CampaignNLReviseResponse>("/api/campaign/revise-nl", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  restoreRevision: (campaignId: string, revisionId: string) =>
    apiFetch<CampaignRecalculateResponse>(`/api/campaign/${campaignId}/restore/${revisionId}`, {
      method: "POST",
    }),

  approveCampaign: (campaignId: string, approvedBy: string, approvalNote: string) =>
    apiFetch<CampaignDetailResponse>(`/api/campaign/${campaignId}/approve`, {
      method: "POST",
      body: JSON.stringify({ approved_by: approvedBy, approval_note: approvalNote }),
    }),

  listHistory: () =>
    apiFetch<{ campaigns: CampaignHistorySummary[]; count: number }>("/api/campaign/history"),

  getCampaignDetail: (campaignId: string) =>
    apiFetch<CampaignDetailResponse>(`/api/campaign/${campaignId}`),

  deleteCampaign: (campaignId: string) =>
    apiFetch<{ status: string; campaign_id: string }>(`/api/campaign/${campaignId}`, {
      method: "DELETE",
    }),

  listCreators: (params: {
    search?: string;
    niche?: string;
    region?: string;
    tier?: string;
    risk_label?: string;
    sort_by?: string;
    limit?: number;
  }) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== "") qs.set(k, String(v));
    });
    return apiFetch<{
      total: number;
      available_niches: string[];
      items: CreatorDirectoryItem[];
    }>(`/api/creators?${qs.toString()}`);
  },

  getCreatorDetail: (creatorId: string) => apiFetch<CreatorDetailResponse>(`/api/creators/${creatorId}`),

  getTrends: (horizonWeeks = 8) => apiFetch<TrendsResponse>(`/api/trends?horizon_weeks=${horizonWeeks}`),

  runAuditor: (nicheFilter?: string, limit = 30) =>
    apiFetch<AuditorResponse>("/api/agents/campaign-auditor", {
      method: "POST",
      body: JSON.stringify({ niche_filter: nicheFilter || null, limit }),
    }),

  getModelEvaluation: () =>
    apiFetch<{
      evaluation: Record<string, unknown>;
      dataset_manifest: Record<string, unknown>;
    }>("/api/model/evaluation"),

  getSettings: () => apiFetch<AppSettings>("/api/settings"),

  updateSettings: (payload: {
    gemini_model?: string;
    default_max_creator_share_pct?: number;
    default_risk_tolerance?: "strict" | "moderate" | "permissive";
  }) =>
    apiFetch<AppSettings>("/api/settings", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  csvExportUrl: (campaignId: string) => `${API_BASE}/api/campaign/${campaignId}/export/csv`,
  pdfExportUrl: (campaignId: string) => `${API_BASE}/api/campaign/${campaignId}/export/pdf`,
};
