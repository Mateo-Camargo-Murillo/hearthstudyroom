-- Hearth schema for Supabase.
-- Run this in the Supabase SQL editor or with the Supabase CLI.
-- It expects Supabase Auth (auth.users). Billing tables have no client write policies.
-- Review before production. This file is the application schema, not a legal or security audit.

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.preferences (
  user_id uuid primary key references auth.users (id) on delete cascade,
  theme text not null default 'system',
  last_room text not null default 'rainy-bedroom',
  timer_auto_switch boolean not null default true,
  notifications_enabled boolean not null default false,
  sound_volumes jsonb not null default '{}'::jsonb,
  active_sounds jsonb not null default '[]'::jsonb,
  timer_presets jsonb not null default '[]'::jsonb,
  long_break_interval integer not null default 4,
  custom_focus_minutes integer,
  custom_short_break_minutes integer,
  custom_long_break_minutes integer,
  routine jsonb,
  favourite_rooms jsonb not null default '[]'::jsonb,
  master_volume real not null default 0.7,
  updated_at timestamptz not null default now()
);

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null,
  completed boolean not null default false,
  completed_at timestamptz,
  priority text,
  due_on text,
  list_name text,
  position integer not null default 0,
  created_at timestamptz not null default now()
);

create index tasks_user_idx on public.tasks (user_id, position);

create table public.study_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  room_id text not null,
  phase text not null,
  planned_seconds integer not null,
  elapsed_seconds integer not null,
  started_at timestamptz not null,
  ended_at timestamptz not null,
  completed boolean not null default false,
  constraint study_sessions_phase_check check (phase in ('focus', 'short_break', 'long_break')),
  constraint study_sessions_elapsed_check check (elapsed_seconds >= 0 and elapsed_seconds <= 28800)
);

create index study_sessions_user_started_idx on public.study_sessions (user_id, started_at desc);

create table public.study_goals (
  user_id uuid primary key references auth.users (id) on delete cascade,
  daily_minutes integer,
  weekly_minutes integer,
  updated_at timestamptz not null default now()
);

create table public.stripe_customers (
  user_id uuid primary key references auth.users (id) on delete cascade,
  stripe_customer_id text not null unique,
  created_at timestamptz not null default now()
);

create table public.subscriptions (
  user_id uuid primary key references auth.users (id) on delete cascade,
  stripe_subscription_id text unique,
  stripe_price_id text,
  status text not null,
  current_period_end timestamptz,
  cancel_at_period_end boolean not null default false,
  plan_interval text,
  latest_invoice_status text,
  updated_at timestamptz not null default now()
);

create table public.stripe_events (
  id text primary key,
  type text not null,
  processed_at timestamptz not null default now()
);

create table public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text not null,
  message text not null,
  created_at timestamptz not null default now()
);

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

create or replace function public.enforce_preference_entitlement()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if public.user_is_premium(new.user_id) then
    return new;
  end if;

  if new.last_room not in ('rainy-bedroom', 'midnight-library', 'night-cafe') then
    if tg_op = 'UPDATE' and old.last_room in ('rainy-bedroom', 'midnight-library', 'night-cafe') then
      new.last_room := old.last_room;
    else
      new.last_room := 'rainy-bedroom';
    end if;
  end if;

  new.timer_presets := '[]'::jsonb;
  new.custom_focus_minutes := null;
  new.custom_short_break_minutes := null;
  new.custom_long_break_minutes := null;
  new.long_break_interval := 4;
  new.routine := null;
  new.favourite_rooms := '[]'::jsonb;

  if jsonb_typeof(new.active_sounds) = 'array'
     and jsonb_array_length(new.active_sounds) > 0
     and new.active_sounds->>0 in ('rain', 'fireplace', 'cafe') then
    new.active_sounds := jsonb_build_array(new.active_sounds->>0);
  else
    new.active_sounds := '[]'::jsonb;
  end if;

  return new;
end;
$$;

create trigger preferences_entitlement
  before insert or update on public.preferences
  for each row execute function public.enforce_preference_entitlement();

create or replace function public.enforce_task_entitlement()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.user_is_premium(new.user_id) then
    new.priority := null;
    new.due_on := null;
    new.list_name := null;
  end if;
  return new;
end;
$$;

create trigger tasks_entitlement
  before insert or update on public.tasks
  for each row execute function public.enforce_task_entitlement();

create or replace function public.enforce_goal_entitlement()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.user_is_premium(new.user_id) then
    new.daily_minutes := null;
    new.weekly_minutes := null;
  end if;
  return new;
end;
$$;

create trigger goals_entitlement
  before insert or update on public.study_goals
  for each row execute function public.enforce_goal_entitlement();

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'display_name', ''));
  insert into public.preferences (user_id) values (new.id);
  insert into public.study_goals (user_id) values (new.id);
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

alter table public.profiles enable row level security;
alter table public.preferences enable row level security;
alter table public.tasks enable row level security;
alter table public.study_sessions enable row level security;
alter table public.study_goals enable row level security;
alter table public.stripe_customers enable row level security;
alter table public.subscriptions enable row level security;
alter table public.stripe_events enable row level security;
alter table public.contact_messages enable row level security;

create policy profiles_select_own on public.profiles for select to authenticated using (id = auth.uid());
create policy profiles_update_own on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
create policy profiles_insert_own on public.profiles for insert to authenticated with check (id = auth.uid());

create policy preferences_all_own on public.preferences for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy tasks_all_own on public.tasks for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy sessions_all_own on public.study_sessions for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy goals_all_own on public.study_goals for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy stripe_customers_select_own on public.stripe_customers for select to authenticated using (user_id = auth.uid());
create policy subscriptions_select_own on public.subscriptions for select to authenticated using (user_id = auth.uid());

-- Table grants are required when automatic API grants are off.
-- authenticated stays limited by the policies above. service_role is server-only.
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

revoke all on public.profiles from anon;
revoke all on public.preferences from anon;
revoke all on public.tasks from anon;
revoke all on public.study_sessions from anon;
revoke all on public.study_goals from anon;
revoke all on public.stripe_customers from anon;
revoke all on public.subscriptions from anon;
revoke all on public.stripe_events from anon, authenticated;
revoke all on public.contact_messages from anon, authenticated;
revoke insert, update, delete on public.subscriptions from anon, authenticated;
revoke insert, update, delete on public.stripe_customers from anon, authenticated;

-- Signed-in users may call this only for their own id. The function enforces that.
revoke all on function public.user_is_premium(uuid) from public, anon;
grant execute on function public.user_is_premium(uuid) to authenticated, service_role;
