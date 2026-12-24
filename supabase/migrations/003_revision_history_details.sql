-- Migration 003: Persist manager_instruction on campaign_revisions
-- Ensures every revision audit record preserves the triggering manager instruction.

alter table if exists public.campaign_revisions
  add column if not exists manager_instruction text not null default '';
