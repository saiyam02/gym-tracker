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
