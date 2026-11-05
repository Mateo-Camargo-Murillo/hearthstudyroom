create table users (
  id text primary key,
  email text not null unique,
  password_hash text not null,
  email_verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table profiles (
  id text primary key references users (id) on delete cascade,
  display_name text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table sessions (
  id text primary key,
  user_id text not null references users (id) on delete cascade,
  token_hash text not null unique,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create index sessions_user_id_idx on sessions (user_id);

create table email_tokens (
  id text primary key,
  user_id text not null references users (id) on delete cascade,
  purpose text not null,
  token_hash text not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create index email_tokens_user_idx on email_tokens (user_id, purpose);

create table preferences (
  user_id text primary key references users (id) on delete cascade,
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

create table tasks (
  id text primary key,
  user_id text not null references users (id) on delete cascade,
  title text not null,
  completed boolean not null default false,
  completed_at timestamptz,
  priority text,
  due_on text,
  list_name text,
  position integer not null default 0,
  created_at timestamptz not null default now()
);

create index tasks_user_idx on tasks (user_id, position);

create table study_sessions (
  id text primary key,
  user_id text not null references users (id) on delete cascade,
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

create index study_sessions_user_started_idx on study_sessions (user_id, started_at desc);

create table study_goals (
  user_id text primary key references users (id) on delete cascade,
  daily_minutes integer,
  weekly_minutes integer,
  updated_at timestamptz not null default now()
);

create table stripe_customers (
  user_id text primary key references users (id) on delete cascade,
  stripe_customer_id text not null unique,
  created_at timestamptz not null default now()
);

create table subscriptions (
  user_id text primary key references users (id) on delete cascade,
  stripe_subscription_id text unique,
  stripe_price_id text,
  status text not null,
  current_period_end timestamptz,
  cancel_at_period_end boolean not null default false,
  plan_interval text,
  latest_invoice_status text,
  updated_at timestamptz not null default now()
);

create table stripe_events (
  id text primary key,
  type text not null,
  processed_at timestamptz not null default now()
);

create table contact_messages (
  id text primary key,
  name text not null,
  email text not null,
  message text not null,
  created_at timestamptz not null default now()
);

create or replace function enforce_preference_entitlement()
returns trigger
language plpgsql
as $$
declare
  premium boolean;
begin
  select exists (
    select 1 from subscriptions s
    where s.user_id = new.user_id
      and (
        (s.status in ('active', 'trialing') and (s.current_period_end is null or s.current_period_end > now()))
        or (s.status in ('past_due', 'canceled') and s.current_period_end is not null and s.current_period_end > now())
      )
  ) into premium;

  if premium then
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
  before insert or update on preferences
  for each row execute function enforce_preference_entitlement();

create or replace function enforce_task_entitlement()
returns trigger
language plpgsql
as $$
declare
  premium boolean;
begin
  select exists (
    select 1 from subscriptions s
    where s.user_id = new.user_id
      and (
        (s.status in ('active', 'trialing') and (s.current_period_end is null or s.current_period_end > now()))
        or (s.status in ('past_due', 'canceled') and s.current_period_end is not null and s.current_period_end > now())
      )
  ) into premium;

  if not premium then
    new.priority := null;
    new.due_on := null;
    new.list_name := null;
  end if;
  return new;
end;
$$;

create trigger tasks_entitlement
  before insert or update on tasks
  for each row execute function enforce_task_entitlement();

create or replace function enforce_goal_entitlement()
returns trigger
language plpgsql
as $$
declare
  premium boolean;
begin
  select exists (
    select 1 from subscriptions s
    where s.user_id = new.user_id
      and (
        (s.status in ('active', 'trialing') and (s.current_period_end is null or s.current_period_end > now()))
        or (s.status in ('past_due', 'canceled') and s.current_period_end is not null and s.current_period_end > now())
      )
  ) into premium;

  if not premium then
    new.daily_minutes := null;
    new.weekly_minutes := null;
  end if;
  return new;
end;
$$;

create trigger goals_entitlement
  before insert or update on study_goals
  for each row execute function enforce_goal_entitlement();
