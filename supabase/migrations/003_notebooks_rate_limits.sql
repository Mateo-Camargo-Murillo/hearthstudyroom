-- Account notebooks, durable rate limits, and safer Stripe event records.
-- Run after 001_init.sql and 002_rooms.sql. Does not delete existing rows.

create table if not exists public.notebooks (
  user_id uuid primary key references auth.users (id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.notebooks enable row level security;

drop policy if exists notebooks_select_own on public.notebooks;
create policy notebooks_select_own on public.notebooks
  for select to authenticated
  using (user_id = auth.uid());

drop policy if exists notebooks_write_own_premium on public.notebooks;
create policy notebooks_write_own_premium on public.notebooks
  for all to authenticated
  using (user_id = auth.uid() and public.user_is_premium(auth.uid()))
  with check (user_id = auth.uid() and public.user_is_premium(auth.uid()));

grant select, insert, update, delete on public.notebooks to authenticated, service_role;
revoke all on public.notebooks from anon;

revoke all on function public.user_is_premium(uuid) from public, anon;
grant execute on function public.user_is_premium(uuid) to authenticated, service_role;

create table if not exists public.rate_limits (
  key text primary key,
  count integer not null,
  reset_at timestamptz not null
);

alter table public.rate_limits enable row level security;
revoke all on public.rate_limits from anon, authenticated;
grant select, insert, update, delete on public.rate_limits to service_role;

create or replace function public.bump_rate_limit(p_key text, p_reset_at timestamptz)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  next_count integer;
begin
  insert into public.rate_limits as r (key, count, reset_at)
  values (p_key, 1, p_reset_at)
  on conflict (key) do update set
    count = case when r.reset_at <= now() then 1 else r.count + 1 end,
    reset_at = case when r.reset_at <= now() then excluded.reset_at else r.reset_at end
  returning count into next_count;
  return next_count;
end;
$$;

revoke all on function public.bump_rate_limit(text, timestamptz) from public, anon, authenticated;
grant execute on function public.bump_rate_limit(text, timestamptz) to service_role;

alter table public.stripe_events add column if not exists status text not null default 'processed';
