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
