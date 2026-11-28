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
