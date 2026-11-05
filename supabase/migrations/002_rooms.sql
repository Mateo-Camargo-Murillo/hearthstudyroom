-- Remap retired room ids and keep the free-room gate on the new set.

update public.preferences
set last_room = case last_room
  when 'rainy-library' then 'midnight-library'
  when 'cozy-bedroom' then 'rainy-bedroom'
  when 'dark-academia' then 'midnight-library'
  when 'autumn-coffee' then 'autumn-library'
  else last_room
end
where last_room in ('rainy-library', 'cozy-bedroom', 'dark-academia', 'autumn-coffee');

update public.preferences
set favourite_rooms = (
  select coalesce(jsonb_agg(to_jsonb(
    case elem
      when 'rainy-library' then 'midnight-library'
      when 'cozy-bedroom' then 'rainy-bedroom'
      when 'dark-academia' then 'midnight-library'
      when 'autumn-coffee' then 'autumn-library'
      else elem
    end
  )), '[]'::jsonb)
  from jsonb_array_elements_text(favourite_rooms) as elem
)
where jsonb_typeof(favourite_rooms) = 'array';

update public.study_sessions
set room_id = case room_id
  when 'rainy-library' then 'midnight-library'
  when 'cozy-bedroom' then 'rainy-bedroom'
  when 'dark-academia' then 'midnight-library'
  when 'autumn-coffee' then 'autumn-library'
  else room_id
end
where room_id in ('rainy-library', 'cozy-bedroom', 'dark-academia', 'autumn-coffee');

alter table public.preferences alter column last_room set default 'rainy-bedroom';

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
