-- Account notebooks, durable rate limits, and safer Stripe event records.
-- Existing users, sessions, tasks, and subscriptions are left untouched.

create table if not exists notebooks (
  user_id text primary key references users (id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists rate_limits (
  key text primary key,
  count integer not null,
  reset_at timestamptz not null
);

alter table stripe_events add column if not exists status text not null default 'processed';

create or replace function bump_rate_limit(p_key text, p_reset_at timestamptz)
returns integer
language plpgsql
as $$
declare
  next_count integer;
begin
  insert into rate_limits as r (key, count, reset_at)
  values (p_key, 1, p_reset_at)
  on conflict (key) do update set
    count = case when r.reset_at <= now() then 1 else r.count + 1 end,
    reset_at = case when r.reset_at <= now() then excluded.reset_at else r.reset_at end
  returning count into next_count;
  return next_count;
end;
$$;
