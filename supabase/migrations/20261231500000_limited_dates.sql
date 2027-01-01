-- The future dates that phones with their clock ahead sent, and the date that each one got. A phone sends
-- a change again when it does not receive the reply, and with a new date it would win over a later edit.
create table gym.limited_dates (
  user_id uuid not null references auth.users (id),
  row_id uuid not null,
  sent_date timestamptz not null,
  given_date timestamptz not null,
  primary key (user_id, row_id, sent_date)
);

alter table gym.limited_dates enable row level security;

-- Without update: these rows never change.
grant select, insert on gym.limited_dates to authenticated;

create policy "Read own limited dates" on gym.limited_dates
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Add own limited dates" on gym.limited_dates
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

-- The date for a row of a user: the one sent, or the time of the server if it is in the future. A date
-- that was in the future the first time keeps the one it got, also when it has already passed.
create function gym.limit_date(owner_id uuid, changed_row_id uuid, date_sent timestamptz)
returns timestamptz
language plpgsql
set search_path = ''
as $$
declare
  first_given_date timestamptz;
begin
  select given_date into first_given_date
  from gym.limited_dates
  where user_id = owner_id and row_id = changed_row_id and sent_date = date_sent;
  if found then
    return first_given_date;
  end if;
  if date_sent is null or date_sent <= now() then
    return date_sent;
  end if;

  insert into gym.limited_dates (user_id, row_id, sent_date, given_date)
  values (owner_id, changed_row_id, date_sent, now());
  return now();
end;
$$;

revoke execute on function gym.limit_date (uuid, uuid, timestamptz) from public;
grant execute on function gym.limit_date (uuid, uuid, timestamptz) to authenticated;

create or replace function gym.limit_future_dates() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = gym.limit_date(new.user_id, new.id, new.updated_at);
  new.deleted_at = gym.limit_date(new.user_id, new.id, new.deleted_at);
  return new;
end;
$$;

create or replace function gym.limit_future_corrections() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = gym.limit_date(new.user_id, new.id, new.updated_at);
  new.corrected_at = gym.limit_date(new.user_id, new.id, new.corrected_at);
  return new;
end;
$$;

create or replace function gym.limit_future_updates() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = gym.limit_date(new.user_id, new.id, new.updated_at);
  return new;
end;
$$;
