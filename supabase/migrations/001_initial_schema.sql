-- CreatorIQ AI — PostgreSQL / Supabase Initial Schema
-- Covers all 5 application tables: creators, campaigns, campaign_revisions, app_settings, model_evaluations.
-- Follows Supabase Postgres best practices: explicit types, targeted indexes, and RLS enabled on all public tables.

create extension if not exists pgcrypto;

-- 1. Anonymized Creator Profiles Catalog (matches creators_profile.parquet + ML/auditor snapshot)
create table if not exists public.creators (
  creator_id text primary key,
  platform text not null default 'youtube',
  display_label text not null,
  primary_category text not null,
  primary_niche text not null,
  region text not null default 'IN',
  tier text not null,
  post_count integer not null default 0,
  estimated_followers bigint not null,
  follower_source text not null, -- 'dexfluence_matched' | 'view_calibrated_proxy'
  median_views bigint not null,
  mean_views bigint not null,
  median_eng_rate double precision not null,
  mean_eng_rate double precision not null default 0,
  views_cv double precision not null default 0,
  max_to_median_ratio double precision not null default 1,
  estimated_cost_inr integer not null,
  cost_basis_note text not null,
  predicted_views_median bigint not null default 0,
  predicted_views_low80 bigint not null default 0,
  predicted_views_high80 bigint not null default 0,
  predicted_engagements_median bigint not null default 0,
  predicted_engagement_rate_pct double precision not null default 0,
  auditor_risk_label text not null default 'LOW_RISK',
  auditor_anomaly_score double precision not null default 0,
  auditor_consistency_score integer not null default 50,
  auditor_risk_signals jsonb not null default '[]'::jsonb,
  topic_keywords jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

create index if not exists idx_creators_niche_region on public.creators (primary_niche, region);
create index if not exists idx_creators_category_tier on public.creators (primary_category, tier);
create index if not exists idx_creators_risk on public.creators (auditor_risk_label);

-- 2. Campaign Runs (Persisted Strategy Plans & History)
create table if not exists public.campaigns (
  id text primary key default ('CMP-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8))),
  user_id uuid references auth.users (id) on delete set null,
  title text not null,
  objective_text text not null,
  objective_type text not null, -- 'engagement' | 'reach' | 'balanced'
  target_audience text not null,
  extracted_topics jsonb not null default '[]'::jsonb,
  budget_inr bigint not null check (budget_inr > 0),
  allocated_inr bigint not null check (allocated_inr >= 0),
  status text not null default 'draft', -- 'draft' | 'approved' | 'archived'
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

-- 3. Campaign Recalculation Revisions (Audit Trail for Budget / Roster Changes)
create table if not exists public.campaign_revisions (
  id text primary key default ('REV-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8))),
  campaign_id text not null references public.campaigns (id) on delete cascade,
  revision_number integer not null check (revision_number >= 1),
  previous_budget_inr bigint not null check (previous_budget_inr > 0),
  new_budget_inr bigint not null check (new_budget_inr > 0),
  change_summary jsonb not null,
  plan_payload jsonb not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_campaign_revisions_campaign on public.campaign_revisions (campaign_id, revision_number desc);

-- 4. Non-Secret Operational Settings (Never stores API keys or credentials)
create table if not exists public.app_settings (
  id text primary key default 'default',
  user_id uuid references auth.users (id) on delete set null,
  gemini_model text not null default 'gemini-helium',
  default_max_creator_share_pct double precision not null default 35.0
    check (default_max_creator_share_pct >= 15.0 and default_max_creator_share_pct <= 100.0),
  default_risk_tolerance text not null default 'moderate'
    check (default_risk_tolerance in ('strict', 'moderate', 'permissive')),
  updated_at timestamptz not null default now()
);

create index if not exists idx_app_settings_user_id on public.app_settings (user_id);

insert into public.app_settings (id, gemini_model, default_max_creator_share_pct, default_risk_tolerance)
values ('default', 'gemini-helium', 35.0, 'moderate')
on conflict (id) do nothing;

-- 5. Model Evaluation Snapshots (Reproducibility Registry)
create table if not exists public.model_evaluations (
  id uuid primary key default gen_random_uuid(),
  model_name text not null,
  dataset_manifest jsonb not null,
  metrics_payload jsonb not null,
  created_at timestamptz not null default now()
);

-- Enable Row-Level Security (RLS) on every exposed public table
alter table public.creators enable row level security;
alter table public.campaigns enable row level security;
alter table public.campaign_revisions enable row level security;
alter table public.app_settings enable row level security;
alter table public.model_evaluations enable row level security;

-- Public catalog read policies (anonymized & aggregate benchmark data only)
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

-- Owner-scoped policies for future Supabase Auth integration (FastAPI server connection bypasses RLS via DB role)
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
