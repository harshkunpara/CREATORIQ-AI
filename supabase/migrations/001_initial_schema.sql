-- CreatorIQ AI — PostgreSQL / Supabase Initial Schema
-- Follows Supabase Postgres best practices: explicit types, indexes, and RLS enabled on all public tables.

create extension if not exists pgcrypto;

-- 1. Anonymized Creator Profiles (Public Read Catalog)
create table if not exists public.creators (
  creator_id text primary key,
  platform text not null default 'youtube',
  primary_category text not null,
  region text not null default 'IN',
  tier text not null,
  post_count integer not null default 0,
  estimated_followers bigint not null,
  follower_source text not null, -- 'dexfluence_matched' | 'view_calibrated_proxy'
  median_views bigint not null,
  mean_views bigint not null,
  median_engagement_rate double precision not null,
  views_cv double precision not null default 0,
  estimated_cost_inr integer not null,
  cost_basis_note text not null,
  auditor_risk_label text not null default 'LOW_RISK',
  auditor_anomaly_score double precision not null default 0,
  updated_at timestamptz not null default now()
);

create index if not exists idx_creators_category_tier on public.creators (primary_category, tier);
create index if not exists idx_creators_risk on public.creators (auditor_risk_label);

-- 2. Campaign Runs (Persisted Strategy Plans & History)
create table if not exists public.campaigns (
  id uuid primary key default gen_random_uuid(),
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
  plan_payload jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_campaigns_created_at on public.campaigns (created_at desc);
create index if not exists idx_campaigns_user_id on public.campaigns (user_id);

-- 3. Campaign Recalculation Revisions (Audit Trail for Budget / Roster Changes)
create table if not exists public.campaign_revisions (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  revision_number integer not null,
  previous_budget_inr bigint not null,
  new_budget_inr bigint not null,
  change_summary jsonb not null,
  plan_payload jsonb not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_campaign_revisions_campaign on public.campaign_revisions (campaign_id, revision_number desc);

-- 4. Model Evaluation Snapshots (Reproducibility Registry)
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
alter table public.model_evaluations enable row level security;

-- Public catalog read policies (creators and model evaluation metrics contain anonymized/aggregate benchmark data only)
create policy "creators_public_read"
  on public.creators for select
  to anon, authenticated
  using (true);

create policy "model_evaluations_public_read"
  on public.model_evaluations for select
  to anon, authenticated
  using (true);

-- Owner-scoped campaign read/write policies for authenticated users
create policy "campaigns_owner_select"
  on public.campaigns for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "campaigns_owner_insert"
  on public.campaigns for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create policy "campaigns_owner_update"
  on public.campaigns for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "campaign_revisions_owner_select"
  on public.campaign_revisions for select
  to authenticated
  using (
    exists (
      select 1 from public.campaigns c
      where c.id = campaign_id and c.user_id = (select auth.uid())
    )
  );
