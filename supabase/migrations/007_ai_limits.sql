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
