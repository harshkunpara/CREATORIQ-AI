-- CreatorIQ AI — Incremental Schema Alignment Migration (002)
-- Safely aligns any database previously initialized with an earlier 001 draft:
-- adds creators ML/niche/audit columns, creates app_settings, ensures campaign approval/revision
-- columns exist, converts empty uuid campaign IDs to TEXT ('CMP-...'), and enforces RLS.

-- 1. Align public.creators with backend catalog + ML & Auditor snapshots
alter table if exists public.creators add column if not exists display_label text not null default '';
alter table if exists public.creators add column if not exists primary_niche text not null default 'General';
alter table if exists public.creators add column if not exists mean_eng_rate double precision not null default 0;
alter table if exists public.creators add column if not exists max_to_median_ratio double precision not null default 1;
alter table if exists public.creators add column if not exists predicted_views_median bigint not null default 0;
alter table if exists public.creators add column if not exists predicted_views_low80 bigint not null default 0;
alter table if exists public.creators add column if not exists predicted_views_high80 bigint not null default 0;
alter table if exists public.creators add column if not exists predicted_engagements_median bigint not null default 0;
alter table if exists public.creators add column if not exists predicted_engagement_rate_pct double precision not null default 0;
alter table if exists public.creators add column if not exists auditor_consistency_score integer not null default 50;
alter table if exists public.creators add column if not exists auditor_risk_signals jsonb not null default '[]'::jsonb;
alter table if exists public.creators add column if not exists topic_keywords jsonb not null default '[]'::jsonb;

do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'creators' and column_name = 'median_engagement_rate'
  ) and not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'creators' and column_name = 'median_eng_rate'
  ) then
    alter table public.creators rename column median_engagement_rate to median_eng_rate;
  end if;
end $$;

create index if not exists idx_creators_niche_region on public.creators (primary_niche, region);

-- 2. Align public.campaigns & public.campaign_revisions ID types + approval columns
do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'campaigns' and column_name = 'id' and data_type = 'uuid'
  ) then
    alter table if exists public.campaign_revisions drop constraint if exists campaign_revisions_campaign_id_fkey;
    alter table public.campaigns alter column id drop default;
    alter table public.campaigns alter column id type text using id::text;
    alter table public.campaigns alter column id set default ('CMP-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)));

    alter table public.campaign_revisions alter column id drop default;
    alter table public.campaign_revisions alter column id type text using id::text;
    alter table public.campaign_revisions alter column id set default ('REV-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)));
    alter table public.campaign_revisions alter column campaign_id type text using campaign_id::text;
    alter table public.campaign_revisions
      add constraint campaign_revisions_campaign_id_fkey
      foreign key (campaign_id) references public.campaigns (id) on delete cascade;
  end if;
end $$;

alter table if exists public.campaigns add column if not exists revision_number integer not null default 1;
alter table if exists public.campaigns add column if not exists approved_by text;
alter table if exists public.campaigns add column if not exists approval_note text;
create index if not exists idx_campaigns_updated_at on public.campaigns (updated_at desc);

-- 3. Ensure non-secret operational settings table exists with strict RLS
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

alter table public.app_settings enable row level security;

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
