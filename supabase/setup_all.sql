-- Gym Tracker: complete database setup (001_init.sql + 002_body.sql combined).
-- Paste this whole file into Supabase → SQL Editor → New query → Run. Safe to run more than once.

-- Gym Tracker schema
-- Run this in Supabase Dashboard → SQL Editor → New query → Run.
--
-- Every table uses a composite primary key (user_id, id) and soft deletes,
-- which keeps the offline-first sync simple: the app upserts dirty rows and
-- pulls everything back, resolving conflicts by `updated_at` (last write wins).

-- ---------- settings (one row per user, id = 'settings') ----------
create table if not exists public.settings (
  user_id      uuid not null default auth.uid() references auth.users on delete cascade,
  id           text not null,
  unit         text not null default 'kg' check (unit in ('kg', 'lb')),
  weekly_goal  int  not null default 3,
  rest_seconds int  not null default 90,
  deleted      boolean not null default false,
  updated_at   timestamptz not null default now(),
  primary key (user_id, id)
);

-- ---------- custom exercises created by the user ----------
create table if not exists public.custom_exercises (
  user_id    uuid not null default auth.uid() references auth.users on delete cascade,
  id         text not null,
  name       text not null,
  muscle     text not null,
  equipment  text,
  type       text not null default 'weight' check (type in ('weight', 'bodyweight', 'time')),
  deleted    boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

-- ---------- per-exercise preferences (custom video link, personal notes) ----------
create table if not exists public.exercise_prefs (
  user_id    uuid not null default auth.uid() references auth.users on delete cascade,
  id         text not null, -- exercise id
  video_url  text,
  notes      text,
  deleted    boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

-- ---------- saved routines ----------
-- exercises: [{ "exerciseId": "bench-press", "sets": 3 }, ...]
create table if not exists public.routines (
  user_id    uuid not null default auth.uid() references auth.users on delete cascade,
  id         text not null,
  name       text not null,
  exercises  jsonb not null default '[]'::jsonb,
  deleted    boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

-- ---------- finished workouts ----------
-- exercises: [{ "exerciseId": "...", "sets": [{ "weight": 40, "reps": 8, "duration": null, "warmup": false, "done": true }] }]
create table if not exists public.workouts (
  user_id     uuid not null default auth.uid() references auth.users on delete cascade,
  id          text not null,
  name        text not null,
  routine_id  text,
  started_at  timestamptz not null,
  finished_at timestamptz not null,
  exercises   jsonb not null default '[]'::jsonb,
  notes       text,
  deleted     boolean not null default false,
  updated_at  timestamptz not null default now(),
  primary key (user_id, id)
);

create index if not exists workouts_user_started_idx on public.workouts (user_id, started_at desc);

-- ---------- Row Level Security: each user sees only their own rows ----------
do $$
declare t text;
begin
  foreach t in array array['settings', 'custom_exercises', 'exercise_prefs', 'routines', 'workouts'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "own rows" on public.%I', t);
    execute format(
      'create policy "own rows" on public.%I for all to authenticated
         using (auth.uid() = user_id) with check (auth.uid() = user_id)', t);
  end loop;
end $$;

-- ---------- Data API access ----------
-- Explicit grants so the app works even if "Grant API access to new tables automatically"
-- was turned off when the project was created. RLS above still limits rows to their owner.
grant usage on schema public to authenticated;
grant select, insert, update, delete on
  public.settings, public.custom_exercises, public.exercise_prefs, public.routines, public.workouts
  to authenticated;

-- v1.1: body profile, body logs (weigh-ins + measurements), progress photos.
-- Run in Supabase Dashboard → SQL Editor after 001_init.sql.

-- ---------- body profile fields on settings ----------
alter table public.settings add column if not exists sex        text check (sex in ('male', 'female'));
alter table public.settings add column if not exists birth_year int;
alter table public.settings add column if not exists height_cm  numeric;
alter table public.settings add column if not exists ethnicity  text;
alter table public.settings add column if not exists activity   text;

-- ---------- weigh-ins & measurements ----------
create table if not exists public.body_logs (
  user_id         uuid not null default auth.uid() references auth.users on delete cascade,
  id              text not null,
  date            timestamptz not null,
  weight_kg       numeric,
  waist_cm        numeric,
  neck_cm         numeric,
  hip_cm          numeric,
  body_fat        numeric,
  body_fat_source text check (body_fat_source in ('tape', 'photo', 'manual')),
  photo_path      text,
  notes           text,
  deleted         boolean not null default false,
  updated_at      timestamptz not null default now(),
  primary key (user_id, id)
);

alter table public.body_logs enable row level security;
drop policy if exists "own rows" on public.body_logs;
create policy "own rows" on public.body_logs for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- ---------- private storage bucket for progress photos ----------
-- Files live at progress-photos/<user_id>/<photo_id>.jpg and only the owner can access them.
insert into storage.buckets (id, name, public)
values ('progress-photos', 'progress-photos', false)
on conflict (id) do nothing;

drop policy if exists "own photos select" on storage.objects;
drop policy if exists "own photos insert" on storage.objects;
drop policy if exists "own photos update" on storage.objects;
drop policy if exists "own photos delete" on storage.objects;

create policy "own photos select" on storage.objects for select to authenticated
  using (bucket_id = 'progress-photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "own photos insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'progress-photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "own photos update" on storage.objects for update to authenticated
  using (bucket_id = 'progress-photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "own photos delete" on storage.objects for delete to authenticated
  using (bucket_id = 'progress-photos' and (storage.foldername(name))[1] = auth.uid()::text);

-- ---------- Data API access (see note in 001_init.sql) ----------
grant select, insert, update, delete on public.body_logs to authenticated;

-- v1.2: allow extended tracking types on custom_exercises (treadmill, cardio_machine, rowing, weight_distance, etc.)
alter table public.custom_exercises drop constraint if exists custom_exercises_type_check;

-- v1.3: Food logging, custom/barcode foods, saved meals & recipes, and nutrition settings.
-- Run in Supabase Dashboard → SQL Editor → New query → Run. Safe to run more than once.

-- ---------- nutrition columns on settings ----------
alter table public.settings add column if not exists nutrition_goal        text check (nutrition_goal in ('cut', 'recomp', 'bulk', 'custom'));
alter table public.settings add column if not exists eat_back_workout_kcal boolean default true;
alter table public.settings add column if not exists custom_kcal           int;
alter table public.settings add column if not exists custom_protein_g      int;
alter table public.settings add column if not exists water_goal_ml         int default 2500;

-- ---------- daily food logs (id = 'YYYY-MM-DD') ----------
create table if not exists public.food_days (
  user_id    uuid not null default auth.uid() references auth.users on delete cascade,
  id         text not null, -- 'YYYY-MM-DD'
  entries    jsonb not null default '[]'::jsonb,
  water_ml   int not null default 0,
  deleted    boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

-- ---------- custom / barcode / label-scanned foods ----------
create table if not exists public.custom_foods (
  user_id      uuid not null default auth.uid() references auth.users on delete cascade,
  id           text not null,
  name         text not null,
  brand        text,
  barcode      text,
  state        text check (state in ('raw', 'cooked', 'prepared')),
  kcal_100g    numeric not null,
  protein_100g numeric not null default 0,
  carbs_100g   numeric not null default 0,
  fat_100g     numeric not null default 0,
  fiber_100g   numeric,
  serving_name text,
  serving_g    numeric,
  source       text,
  deleted      boolean not null default false,
  updated_at   timestamptz not null default now(),
  primary key (user_id, id)
);

-- ---------- saved meals & multi-serving recipes ----------
create table if not exists public.saved_meals (
  user_id    uuid not null default auth.uid() references auth.users on delete cascade,
  id         text not null,
  name       text not null,
  servings   numeric not null default 1,
  items      jsonb not null default '[]'::jsonb,
  deleted    boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

-- ---------- Row Level Security & Data API grants ----------
do $$
declare t text;
begin
  foreach t in array array['food_days', 'custom_foods', 'saved_meals'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "own rows" on public.%I', t);
    execute format(
      'create policy "own rows" on public.%I for all to authenticated
         using (auth.uid() = user_id) with check (auth.uid() = user_id)', t);
  end loop;
end $$;

grant select, insert, update, delete on
  public.food_days, public.custom_foods, public.saved_meals
  to authenticated;

-- 005_experience.sql
alter table public.settings
  add column if not exists experience text;

-- ==================== 006_checkins.sql ====================
-- v1.5: onboarding profile fields, daily/weekly check-ins, extra body measurements, life events.
-- Run in Supabase Dashboard → SQL Editor → New query → Run. Safe to run more than once.
-- (Includes 005_experience.sql, so it doesn't matter whether that one was run.)

-- ---------- profile & goal fields on settings ----------
alter table public.settings add column if not exists experience       text;
alter table public.settings add column if not exists target_weight_kg numeric;
alter table public.settings add column if not exists target_date      text;   -- 'YYYY-MM-DD'
alter table public.settings add column if not exists diet_type        text;
alter table public.settings add column if not exists allergies        jsonb;  -- ["dairy", "nuts", ...]
alter table public.settings add column if not exists health_flags     jsonb;  -- [] = "none apply", null = not answered
alter table public.settings add column if not exists onboarded_at     timestamptz;

-- ---------- extra measurements + 3-pose photos on body logs ----------
alter table public.body_logs add column if not exists chest_cm        numeric;
alter table public.body_logs add column if not exists arm_cm          numeric;
alter table public.body_logs add column if not exists thigh_cm        numeric;
alter table public.body_logs add column if not exists calf_cm         numeric;
alter table public.body_logs add column if not exists photo_side_path text;
alter table public.body_logs add column if not exists photo_back_path text;

-- allow DEXA and smart-scale body-fat readings
alter table public.body_logs drop constraint if exists body_logs_body_fat_source_check;
alter table public.body_logs add constraint body_logs_body_fat_source_check
  check (body_fat_source in ('tape', 'photo', 'manual', 'dexa', 'scale'));

-- ---------- daily check-ins (id = 'YYYY-MM-DD') ----------
create table if not exists public.checkins (
  user_id     uuid not null default auth.uid() references auth.users on delete cascade,
  id          text not null, -- 'YYYY-MM-DD'
  sleep_hours numeric,
  energy      int,           -- 1–5
  avg_steps   int,           -- weekly check-in: average daily steps
  week_rating int,           -- weekly check-in: 1–5
  note        text,
  deleted     boolean not null default false,
  updated_at  timestamptz not null default now(),
  primary key (user_id, id)
);

-- ---------- life events (creatine, illness, travel, period, ...) ----------
create table if not exists public.life_events (
  user_id    uuid not null default auth.uid() references auth.users on delete cascade,
  id         text not null,
  date       text not null,  -- 'YYYY-MM-DD'
  end_date   text,           -- optional, for multi-day events (ill, travel, injury)
  type       text not null,
  note       text,
  deleted    boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

alter table public.checkins    enable row level security;
alter table public.life_events enable row level security;

drop policy if exists "own rows" on public.checkins;
create policy "own rows" on public.checkins for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "own rows" on public.life_events;
create policy "own rows" on public.life_events for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

grant select, insert, update, delete on public.checkins    to authenticated;
grant select, insert, update, delete on public.life_events to authenticated;

-- ==================== 007_ai_limits.sql ====================
-- v1.6: Per-user daily AI quota (protects your Gemini API key; 100% additive, touches NO existing tables or data).
-- Safe to run more than once in Supabase Dashboard → SQL Editor → New query → Run.

create table if not exists public.ai_usage (
  user_id    uuid not null default auth.uid() references auth.users on delete cascade,
  day        date not null default current_date,
  count      int  not null default 0,
  updated_at timestamptz not null default now(),
  primary key (user_id, day)
);

alter table public.ai_usage enable row level security;

drop policy if exists "own rows" on public.ai_usage;
create policy "own rows" on public.ai_usage for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

grant select, insert, update on public.ai_usage to authenticated;

-- Atomic check-and-increment: returns { allowed, used, limit } for the signed-in user today.
create or replace function public.consume_ai_quota(daily_limit int default 5)
returns jsonb
language plpgsql
security invoker
as $$
declare
  uid uuid := auth.uid();
  cur int;
begin
  if uid is null then
    return jsonb_build_object('allowed', false, 'used', 0, 'limit', daily_limit);
  end if;

  insert into public.ai_usage (user_id, day, count)
  values (uid, current_date, 0)
  on conflict (user_id, day) do nothing;

  select count into cur from public.ai_usage where user_id = uid and day = current_date for update;

  if cur >= daily_limit then
    return jsonb_build_object('allowed', false, 'used', cur, 'limit', daily_limit);
  end if;

  update public.ai_usage set count = cur + 1, updated_at = now() where user_id = uid and day = current_date;
  return jsonb_build_object('allowed', true, 'used', cur + 1, 'limit', daily_limit);
end;
$$;

grant execute on function public.consume_ai_quota(int) to authenticated;

-- =====================================================================
-- 008_public_shares.sql (Public shareable progress pages)
-- =====================================================================

create table if not exists public.public_shares (
  slug text primary key,
  user_id uuid not null unique references auth.users(id) on delete cascade,
  active boolean not null default true,
  snapshot jsonb not null,
  views integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.public_shares enable row level security;

drop policy if exists "public read active shares" on public.public_shares;
create policy "public read active shares" on public.public_shares
  for select to anon, authenticated
  using (active = true or auth.uid() = user_id);

drop policy if exists "owner manage shares" on public.public_shares;
create policy "owner manage shares" on public.public_shares
  for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

grant select on public.public_shares to anon, authenticated;
grant insert, update, delete on public.public_shares to authenticated;

create or replace function public.record_share_view(p_slug text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.public_shares
  set views = views + 1
  where slug = p_slug
    and active = true
    and (auth.uid() is null or auth.uid() <> user_id);
end;
$$;

grant execute on function public.record_share_view(text) to anon, authenticated;


-- =====================================================================
-- 009_telemetry.sql (Lightweight batched product & crash telemetry)
-- =====================================================================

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

drop policy if exists "clients insert telemetry" on public.app_events;
create policy "clients insert telemetry" on public.app_events
  for insert to anon, authenticated
  with check (user_id is null or user_id = auth.uid());

grant insert on public.app_events to anon, authenticated;
grant usage, select on sequence public.app_events_id_seq to anon, authenticated;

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

revoke all on public.v_metrics_installs from anon, authenticated;
revoke all on public.v_metrics_install_funnel from anon, authenticated;
revoke all on public.v_metrics_features from anon, authenticated;
revoke all on public.v_metrics_errors from anon, authenticated;
revoke all on public.v_metrics_share_funnel from anon, authenticated;
