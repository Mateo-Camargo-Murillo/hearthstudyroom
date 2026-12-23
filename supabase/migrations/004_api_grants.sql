-- Re-apply API grants and the premium check for a database that already ran
-- 001_init.sql, 002_rooms.sql, and 003_notebooks_rate_limits.sql.
-- Safe to run more than once. Does not drop tables or delete rows.
-- Row Level Security policies are left unchanged.

grant usage on schema public to authenticated, service_role;

grant select, insert, update, delete on public.profiles to authenticated, service_role;
grant select, insert, update, delete on public.preferences to authenticated, service_role;
grant select, insert, update, delete on public.tasks to authenticated, service_role;
grant select, insert, update, delete on public.study_sessions to authenticated, service_role;
grant select, insert, update, delete on public.study_goals to authenticated, service_role;
grant select on public.subscriptions to authenticated;
grant select, insert, update, delete on public.subscriptions to service_role;
grant select on public.stripe_customers to authenticated;
grant select, insert, update, delete on public.stripe_customers to service_role;
grant select, insert, update, delete on public.stripe_events to service_role;
grant select, insert, update, delete on public.contact_messages to service_role;
grant select, insert, update, delete on public.notebooks to authenticated, service_role;
grant select, insert, update, delete on public.rate_limits to service_role;

revoke all on public.profiles from anon;
revoke all on public.preferences from anon;
revoke all on public.tasks from anon;
revoke all on public.study_sessions from anon;
revoke all on public.study_goals from anon;
revoke all on public.stripe_customers from anon;
revoke all on public.subscriptions from anon;
revoke all on public.notebooks from anon;
revoke all on public.stripe_events from anon, authenticated;
revoke all on public.contact_messages from anon, authenticated;
revoke all on public.rate_limits from anon, authenticated;
revoke insert, update, delete on public.subscriptions from anon, authenticated;
revoke insert, update, delete on public.stripe_customers from anon, authenticated;

create or replace function public.user_is_premium(uid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.subscriptions s
    where s.user_id = uid
      and (
        uid = (select auth.uid())
        or coalesce((select auth.role()), '') = 'service_role'
      )
      and (
        (s.status in ('active', 'trialing') and (s.current_period_end is null or s.current_period_end > now()))
        or (s.status in ('past_due', 'canceled') and s.current_period_end is not null and s.current_period_end > now())
      )
  );
$$;

revoke all on function public.user_is_premium(uuid) from public, anon;
grant execute on function public.user_is_premium(uuid) to authenticated, service_role;

revoke all on function public.bump_rate_limit(text, timestamptz) from public, anon, authenticated;
grant execute on function public.bump_rate_limit(text, timestamptz) to service_role;
