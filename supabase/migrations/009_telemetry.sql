-- 009_telemetry.sql — Ultra-lightweight, batched product & crash telemetry (100% additive).
-- Safe to re-run; never modifies or touches any existing user tables.
-- Clients are INSERT-only (zero SELECT access via API); owner views are queryable in Supabase SQL Editor.

create table if not exists public.app_events (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  device_id text not null,
  user_id uuid references auth.users(id) on delete set null,
  event text not null check (char_length(event) <= 64),
  screen text check (screen is null or char_length(screen) <= 64),
  os text check (os is null or os in ('android', 'ios', 'desktop')),
  mode text check (mode is null or mode in ('pwa', 'web', 'in_app')),
  props jsonb not null default '{}'::jsonb
);

create index if not exists app_events_created_at_idx on public.app_events (created_at desc);
create index if not exists app_events_event_created_idx on public.app_events (event, created_at desc);

alter table public.app_events enable row level security;

-- Write-only policy for clients: anon can only insert with user_id IS NULL; authenticated with NULL or their own uid
drop policy if exists "clients insert telemetry" on public.app_events;
create policy "clients insert telemetry" on public.app_events
  for insert to anon, authenticated
  with check (user_id is null or user_id = auth.uid());

grant insert on public.app_events to anon, authenticated;
grant usage, select on sequence public.app_events_id_seq to anon, authenticated;

-- =====================================================================
-- Owner-only analytics views (query directly in Supabase SQL Editor)
-- =====================================================================

-- 1) Installed PWA vs Web vs In-App Browser (last 30 days)
create or replace view public.v_metrics_installs
with (security_invoker = true) as
select
  coalesce(mode, 'unknown') as mode,
  coalesce(os, 'unknown') as os,
  count(distinct device_id) as unique_devices_30d,
  count(distinct user_id) filter (where user_id is not null) as signed_in_users_30d,
  count(*) filter (where event = 'session_start') as sessions_30d
from public.app_events
where created_at >= now() - interval '30 days'
group by 1, 2
order by unique_devices_30d desc;

-- 2) Install funnel conversion (last 30 days)
create or replace view public.v_metrics_install_funnel
with (security_invoker = true) as
select
  event,
  coalesce(os, 'unknown') as os,
  count(*) as total_events,
  count(distinct device_id) as unique_devices
from public.app_events
where created_at >= now() - interval '30 days'
  and event in (
    'install_prompt_available',
    'install_clicked',
    'install_accepted',
    'install_dismissed',
    'install_guide_opened',
    'app_installed'
  )
group by 1, 2
order by event, unique_devices desc;

-- 3) Most-used features & screens (last 30 days)
create or replace view public.v_metrics_features
with (security_invoker = true) as
select
  event,
  coalesce(screen, '') as screen,
  count(*) as total_uses,
  count(distinct device_id) as unique_devices,
  count(distinct user_id) filter (where user_id is not null) as unique_users
from public.app_events
where created_at >= now() - interval '30 days'
  and event not in ('error', 'session_start')
group by 1, 2
order by total_uses desc;

-- 4) Crashes & errors grouped by message + screen + OS (last 30 days)
create or replace view public.v_metrics_errors
with (security_invoker = true) as
select
  coalesce(props->>'source', 'runtime') as error_source,
  coalesce(props->>'message', 'unknown') as message,
  coalesce(screen, '') as screen,
  coalesce(os, 'unknown') as os,
  coalesce(mode, 'unknown') as mode,
  count(*) as occurrences,
  count(distinct device_id) as affected_devices,
  max(created_at) as last_seen,
  (array_agg(props->>'stack' order by created_at desc))[1] as latest_stack
from public.app_events
where created_at >= now() - interval '30 days'
  and event = 'error'
group by 1, 2, 3, 4, 5
order by occurrences desc, last_seen desc;

-- 5) Viral progress-link referral funnel (last 30 days)
create or replace view public.v_metrics_share_funnel
with (security_invoker = true) as
with share_devices as (
  select distinct device_id, coalesce(props->>'kind', case when screen = '/p/demo' then 'demo' else 'user' end) as link_kind
  from public.app_events
  where created_at >= now() - interval '30 days'
    and (event = 'share_page_viewed' or screen in ('/p/demo', '/p/:slug'))
)
select
  sd.link_kind,
  count(distinct sd.device_id) as viewed_progress_link,
  count(distinct e.device_id) filter (where e.event = 'share_cta_clicked') as clicked_join_cta,
  count(distinct e.device_id) filter (where e.event in ('auth_signin', 'auth_signup')) as started_signup_or_login,
  count(distinct e.device_id) filter (where e.event in ('install_accepted', 'app_installed')) as installed_app
from share_devices sd
left join public.app_events e
  on e.device_id = sd.device_id
 and e.created_at >= now() - interval '30 days'
group by 1
order by viewed_progress_link desc;

-- Lock views to owner/service_role only (no public API reads)
revoke all on public.v_metrics_installs from anon, authenticated;
revoke all on public.v_metrics_install_funnel from anon, authenticated;
revoke all on public.v_metrics_features from anon, authenticated;
revoke all on public.v_metrics_errors from anon, authenticated;
revoke all on public.v_metrics_share_funnel from anon, authenticated;
