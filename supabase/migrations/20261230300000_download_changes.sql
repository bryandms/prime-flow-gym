-- Numbers every change, so a phone can ask only for what changed since its last download.
create sequence gym.server_seq;
grant usage on sequence gym.server_seq to authenticated;

-- The default numbers the rows saved before this version. Later, the trigger does it.
alter table gym.routines
  add column server_seq bigint not null default nextval('gym.server_seq');
alter table gym.exercises
  add column server_seq bigint not null default nextval('gym.server_seq');
alter table gym.routine_exercises
  add column server_seq bigint not null default nextval('gym.server_seq');
alter table gym.planned_sets
  add column server_seq bigint not null default nextval('gym.server_seq');

alter table gym.routines alter column server_seq drop default;
alter table gym.exercises alter column server_seq drop default;
alter table gym.routine_exercises alter column server_seq drop default;
alter table gym.planned_sets alter column server_seq drop default;

-- The lock is the one of gym.push_routines, held until the batch is saved. Without it, a batch could
-- end after another one with higher numbers was downloaded, and its rows would never be.
create function gym.number_change() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(new.user_id::text, 0));
  new.server_seq = nextval('gym.server_seq');
  return new;
end;
$$;

create trigger number_change
  before insert or update on gym.routines
  for each row execute function gym.number_change();

create trigger number_change
  before insert or update on gym.exercises
  for each row execute function gym.number_change();

create trigger number_change
  before insert or update on gym.routine_exercises
  for each row execute function gym.number_change();

create trigger number_change
  before insert or update on gym.planned_sets
  for each row execute function gym.number_change();

-- Like gym.pull_changes, but returns only the rows changed after the cursor, and the cursor for the
-- next download. Both come from the same query, so a batch saved meanwhile cannot be skipped. It has
-- another name because the apps from before this version expect everything.
create function gym.pull_changes_v2(previous_cursor bigint) returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select jsonb_build_object(
    'cursor', greatest(
      previous_cursor,
      (select max(server_seq) from gym.routines),
      (select max(server_seq) from gym.exercises),
      (select max(server_seq) from gym.routine_exercises),
      (select max(server_seq) from gym.planned_sets)
    ),
    'routines', (
      select coalesce(jsonb_agg(routine), '[]')
      from (
        select id, name, is_available, created_at, updated_at, deleted_at
        from gym.routines
        where server_seq > previous_cursor
      ) as routine
    ),
    'exercises', (
      select coalesce(jsonb_agg(exercise), '[]')
      from (
        select id, name, created_at, updated_at
        from gym.exercises
        where server_seq > previous_cursor
      ) as exercise
    ),
    'routine_exercises', (
      select coalesce(jsonb_agg(routine_exercise), '[]')
      from (
        select id, routine_id, exercise_id, position, weight_unit, created_at, updated_at, deleted_at
        from gym.routine_exercises
        where server_seq > previous_cursor
      ) as routine_exercise
    ),
    'planned_sets', (
      select coalesce(jsonb_agg(planned_set), '[]')
      from (
        select id, routine_exercise_id, position, reps, weight, created_at, updated_at, deleted_at
        from gym.planned_sets
        where server_seq > previous_cursor
      ) as planned_set
    )
  );
$$;

revoke execute on function gym.pull_changes_v2 (bigint) from public;
grant execute on function gym.pull_changes_v2 (bigint) to authenticated;
