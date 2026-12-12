-- 008: Public shareable progress snapshots (100% additive, never touches existing user tables)
-- Stores ONLY the user-approved summary JSON snapshot (never raw food logs, emails, or photos).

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

-- Anyone (logged out or logged in) can view active shared progress pages; owner can always see their own row
drop policy if exists "public read active shares" on public.public_shares;
create policy "public read active shares" on public.public_shares
  for select to anon, authenticated
  using (active = true or auth.uid() = user_id);

-- Only the signed-in owner can create, update, or revoke/delete their share
drop policy if exists "owner manage shares" on public.public_shares;
create policy "owner manage shares" on public.public_shares
  for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

grant select on public.public_shares to anon, authenticated;
grant insert, update, delete on public.public_shares to authenticated;

-- Increment public view count safely without giving anon write access to the table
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
