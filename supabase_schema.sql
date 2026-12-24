-- ============================================================================
-- CREATORIQ AI — Complete Supabase PostgreSQL Schema
-- Execute in: Supabase Dashboard -> SQL Editor -> New Query -> Run
--
-- Tables covered:
--   1. public.creators            (Anonymized creator profiles, ML forecasts, & audit signals)
--   2. public.campaigns           (Persisted multi-agent campaign strategy plans)
--   3. public.campaign_revisions  (Budget & roster recalculation audit trail)
--   4. public.app_settings        (Non-secret optimizer & model defaults; zero API keys)
--   5. public.model_evaluations   (Chronological ML validation & dataset manifest registry)
-- ============================================================================

create extension if not exists pgcrypto;

-- Helper trigger function with fixed search_path per Supabase security best practices
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ----------------------------------------------------------------------------
-- 1. Anonymized Creator Profiles Catalog
-- ----------------------------------------------------------------------------
create table if not exists public.creators (
  creator_id text primary key,
  platform text not null default 'youtube',
  display_label text not null default '',
  primary_category text not null,
  primary_niche text not null default 'General',
  region text not null default 'IN',
  tier text not null,
  post_count integer not null default 0 check (post_count >= 0),
  estimated_followers bigint not null check (estimated_followers >= 0),
  follower_source text not null, -- 'dexfluence_matched' | 'view_calibrated_proxy'
  median_views bigint not null check (median_views >= 0),
  mean_views bigint not null check (mean_views >= 0),
  median_eng_rate double precision not null default 0 check (median_eng_rate >= 0),
  mean_eng_rate double precision not null default 0 check (mean_eng_rate >= 0),
  views_cv double precision not null default 0 check (views_cv >= 0),
  max_to_median_ratio double precision not null default 1 check (max_to_median_ratio >= 0),
  estimated_cost_inr integer not null check (estimated_cost_inr >= 0),
  cost_basis_note text not null default '',
  predicted_views_median bigint not null default 0 check (predicted_views_median >= 0),
  predicted_views_low80 bigint not null default 0 check (predicted_views_low80 >= 0),
  predicted_views_high80 bigint not null default 0 check (predicted_views_high80 >= 0),
  predicted_engagements_median bigint not null default 0 check (predicted_engagements_median >= 0),
  predicted_engagement_rate_pct double precision not null default 0 check (predicted_engagement_rate_pct >= 0),
  auditor_risk_label text not null default 'LOW_RISK'
    check (auditor_risk_label in ('LOW_RISK', 'ELEVATED_RISK_SIGNAL', 'HIGH_RISK_SIGNAL', 'INSUFFICIENT_EVIDENCE')),
  auditor_anomaly_score double precision not null default 0,
  auditor_consistency_score integer not null default 50 check (auditor_consistency_score >= 0 and auditor_consistency_score <= 100),
  auditor_risk_signals jsonb not null default '[]'::jsonb,
  topic_keywords jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

create index if not exists idx_creators_niche_region on public.creators (primary_niche, region);
create index if not exists idx_creators_category_tier on public.creators (primary_category, tier);
create index if not exists idx_creators_risk on public.creators (auditor_risk_label);

drop trigger if exists trg_creators_updated_at on public.creators;
create trigger trg_creators_updated_at
  before update on public.creators
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 2. Campaign Runs (Persisted Strategy Plans & History)
-- ----------------------------------------------------------------------------
create table if not exists public.campaigns (
  id text primary key default ('CMP-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8))),
  user_id uuid references auth.users (id) on delete set null,
  title text not null,
  objective_text text not null,
  objective_type text not null check (objective_type in ('engagement', 'reach', 'balanced')),
  target_audience text not null,
  extracted_topics jsonb not null default '[]'::jsonb,
  budget_inr bigint not null check (budget_inr > 0),
  allocated_inr bigint not null check (allocated_inr >= 0),
  status text not null default 'draft' check (status in ('draft', 'approved', 'archived')),
  llm_mode text not null,
  revision_number integer not null default 1 check (revision_number >= 1),
  approved_by text,
  approval_note text,
  plan_payload jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_campaigns_created_at on public.campaigns (created_at desc);
create index if not exists idx_campaigns_updated_at on public.campaigns (updated_at desc);
create index if not exists idx_campaigns_user_id on public.campaigns (user_id);

drop trigger if exists trg_campaigns_updated_at on public.campaigns;
create trigger trg_campaigns_updated_at
  before update on public.campaigns
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 3. Campaign Recalculation Revisions (Audit Trail for Budget / Roster Edits)
-- ----------------------------------------------------------------------------
create table if not exists public.campaign_revisions (
  id text primary key default ('REV-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8))),
  campaign_id text not null references public.campaigns (id) on delete cascade,
  revision_number integer not null check (revision_number >= 1),
  manager_instruction text not null default '',
  previous_budget_inr bigint not null check (previous_budget_inr > 0),
  new_budget_inr bigint not null check (new_budget_inr > 0),
  change_summary jsonb not null,
  plan_payload jsonb not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_campaign_revisions_campaign on public.campaign_revisions (campaign_id, revision_number desc, created_at desc);

-- ----------------------------------------------------------------------------
-- 4. Non-Secret Operational Settings (Never stores API keys or credentials)
-- ----------------------------------------------------------------------------
create table if not exists public.app_settings (
  id text primary key default 'default',
  user_id uuid references auth.users (id) on delete set null,
  gemini_model text not null default 'gemini-helium'
    check (gemini_model in ('gemini-helium', 'gemini-4-neon', 'gemini-4-carbon')),
  default_max_creator_share_pct double precision not null default 35.0
    check (default_max_creator_share_pct >= 15.0 and default_max_creator_share_pct <= 100.0),
  default_risk_tolerance text not null default 'moderate'
    check (default_risk_tolerance in ('strict', 'moderate', 'permissive')),
  updated_at timestamptz not null default now()
);

create index if not exists idx_app_settings_user_id on public.app_settings (user_id);

drop trigger if exists trg_app_settings_updated_at on public.app_settings;
create trigger trg_app_settings_updated_at
  before update on public.app_settings
  for each row execute function public.set_updated_at();

insert into public.app_settings (id, gemini_model, default_max_creator_share_pct, default_risk_tolerance)
values ('default', 'gemini-helium', 35.0, 'moderate')
on conflict (id) do nothing;

-- ----------------------------------------------------------------------------
-- 5. Model Evaluation Snapshots (Chronological ML Validation Registry)
-- ----------------------------------------------------------------------------
create table if not exists public.model_evaluations (
  id uuid primary key default gen_random_uuid(),
  model_name text not null,
  dataset_manifest jsonb not null,
  metrics_payload jsonb not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_model_evaluations_created_at on public.model_evaluations (created_at desc);

-- ----------------------------------------------------------------------------
-- 6. Row-Level Security (RLS) Policies
-- FastAPI server-side Postgres connections bypass RLS via privileged DB role.
-- Policies enforce strict public-read for anonymized catalogs and owner-scoped
-- access for authenticated Supabase client queries.
-- ----------------------------------------------------------------------------
alter table public.creators enable row level security;
alter table public.campaigns enable row level security;
alter table public.campaign_revisions enable row level security;
alter table public.app_settings enable row level security;
alter table public.model_evaluations enable row level security;

-- Public read-only catalog access (anonymized creators & aggregate model benchmarks)
drop policy if exists "creators_public_read" on public.creators;
create policy "creators_public_read"
  on public.creators for select
  to anon, authenticated
  using (true);

drop policy if exists "model_evaluations_public_read" on public.model_evaluations;
create policy "model_evaluations_public_read"
  on public.model_evaluations for select
  to anon, authenticated
  using (true);

-- Owner-scoped campaigns policies
drop policy if exists "campaigns_owner_select" on public.campaigns;
create policy "campaigns_owner_select"
  on public.campaigns for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "campaigns_owner_insert" on public.campaigns;
create policy "campaigns_owner_insert"
  on public.campaigns for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "campaigns_owner_update" on public.campaigns;
create policy "campaigns_owner_update"
  on public.campaigns for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "campaigns_owner_delete" on public.campaigns;
create policy "campaigns_owner_delete"
  on public.campaigns for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- Owner-scoped campaign_revisions policies
drop policy if exists "campaign_revisions_owner_select" on public.campaign_revisions;
create policy "campaign_revisions_owner_select"
  on public.campaign_revisions for select
  to authenticated
  using (
    exists (
      select 1 from public.campaigns c
      where c.id = campaign_id and c.user_id = (select auth.uid())
    )
  );

drop policy if exists "campaign_revisions_owner_insert" on public.campaign_revisions;
create policy "campaign_revisions_owner_insert"
  on public.campaign_revisions for insert
  to authenticated
  with check (
    exists (
      select 1 from public.campaigns c
      where c.id = campaign_id and c.user_id = (select auth.uid())
    )
  );

-- Owner-scoped app_settings policies
drop policy if exists "app_settings_owner_select" on public.app_settings;
create policy "app_settings_owner_select"
  on public.app_settings for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "app_settings_owner_insert" on public.app_settings;
create policy "app_settings_owner_insert"
  on public.app_settings for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "app_settings_owner_update" on public.app_settings;
create policy "app_settings_owner_update"
  on public.app_settings for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "app_settings_owner_delete" on public.app_settings;
create policy "app_settings_owner_delete"
  on public.app_settings for delete
  to authenticated
  using ((select auth.uid()) = user_id);
