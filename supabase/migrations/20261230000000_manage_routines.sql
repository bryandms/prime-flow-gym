alter table gym.routines
  add column is_available boolean not null default true,
  add column deleted_at timestamptz;

-- Without id, user_id and created_at: they never change.
grant update (name, is_available, updated_at, deleted_at) on gym.routines to authenticated;

create policy "Change own routines" on gym.routines
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- A phone with its clock ahead would otherwise win over every later change.
create function gym.limit_future_dates() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = least(new.updated_at, now());
  new.deleted_at = case when new.deleted_at is not null then least(new.deleted_at, now()) end;
  return new;
end;
$$;

create trigger limit_future_dates
  before insert or update on gym.routines
  for each row execute function gym.limit_future_dates();

update gym.routines set updated_at = now() where updated_at > now();

-- Saves a batch of routines. The newest version of each one wins, and a deletion always wins.
create function gym.push_routines(changes jsonb) returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  -- One batch per user at a time, so two devices cannot block each other halfway.
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text, 0));

  -- The trigger runs before the conflict is resolved, so excluded has the limited dates.
  insert into gym.routines as saved (id, name, is_available, created_at, updated_at, deleted_at)
  select id, name, is_available, created_at, updated_at, deleted_at
  from jsonb_to_recordset(changes) as change (
    id uuid,
    name text,
    is_available boolean,
    created_at timestamptz,
    updated_at timestamptz,
    deleted_at timestamptz
  )
  on conflict (id) do update set
    name = excluded.name,
    is_available = excluded.is_available,
    updated_at = excluded.updated_at,
    deleted_at = excluded.deleted_at
  where saved.deleted_at is null
    and (excluded.deleted_at is not null or excluded.updated_at > saved.updated_at);
end;
$$;

revoke execute on function gym.push_routines (jsonb) from public;
grant execute on function gym.push_routines (jsonb) to authenticated;
