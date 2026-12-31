-- A set has reps or a time, unless it is to failure: then only its result has them. Postgres named the
-- replaced checks, and the two of workout_sets differ only in a number, so both get a name here.
alter table gym.planned_sets
  add column is_to_failure boolean not null default false,
  drop constraint planned_sets_check,
  add constraint planned_sets_target_check
    check (num_nonnulls(reps, duration_seconds) = case when is_to_failure then 0 else 1 end);

alter table gym.workout_sets
  add column is_to_failure boolean not null default false,
  drop constraint workout_sets_check,
  drop constraint workout_sets_check1,
  add constraint workout_sets_target_check check (
    num_nonnulls(planned_reps, planned_duration_seconds) = case when is_to_failure then 0 else 1 end
  ),
  -- One that was not done has no results.
  add constraint workout_sets_result_check
    check (num_nonnulls(reps, duration_seconds) = num_nonnulls(completed_at));

grant update (is_to_failure) on gym.planned_sets to authenticated;

-- Older apps do not know the mark, so they change the target of a marked set without removing it. Their
-- newest version wins whole. A set that arrives with both is still rejected, because its checks run
-- before the conflict is resolved.
create function gym.remove_failure_mark() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.is_to_failure = false;
  return new;
end;
$$;

create trigger remove_failure_mark
  before update on gym.planned_sets
  for each row
  when (old.is_to_failure and num_nonnulls(new.reps, new.duration_seconds) = 1)
  execute function gym.remove_failure_mark();

-- Like gym.push_changes_v7, with the mark of the sets to failure. It has another name because the
-- first one would ignore the mark without an error, and the app would take it as saved.
create function gym.push_changes_v8(changes jsonb) returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  perform gym.push_routines(changes -> 'routines');

  insert into gym.exercises (id, name, type, created_at, updated_at)
  select id, name, type, created_at, updated_at
  from jsonb_to_recordset(changes -> 'exercises') as change (
    id uuid,
    name text,
    type text,
    created_at timestamptz,
    updated_at timestamptz
  )
  on conflict (id) do nothing;

  insert into gym.routine_exercises as saved
    (id, routine_id, exercise_id, position, rest_seconds, created_at, updated_at, deleted_at)
  select id, routine_id, exercise_id, position, rest_seconds, created_at, updated_at, deleted_at
  from jsonb_to_recordset(changes -> 'routine_exercises') as change (
    id uuid,
    routine_id uuid,
    exercise_id uuid,
    position integer,
    rest_seconds integer,
    created_at timestamptz,
    updated_at timestamptz,
    deleted_at timestamptz
  )
  on conflict (id) do update set
    rest_seconds = excluded.rest_seconds,
    updated_at = excluded.updated_at,
    deleted_at = excluded.deleted_at
  where saved.deleted_at is null
    and (excluded.deleted_at is not null or excluded.updated_at > saved.updated_at);

  insert into gym.planned_sets as saved (
    id, routine_exercise_id, position, reps, duration_seconds, is_to_failure, weight, weight_unit,
    created_at, updated_at, deleted_at
  )
  select
    id, routine_exercise_id, position, reps, duration_seconds, is_to_failure, weight, weight_unit,
    created_at, updated_at, deleted_at
  from jsonb_to_recordset(changes -> 'planned_sets') as change (
    id uuid,
    routine_exercise_id uuid,
    position integer,
    reps integer,
    duration_seconds integer,
    is_to_failure boolean,
    weight numeric,
    weight_unit text,
    created_at timestamptz,
    updated_at timestamptz,
    deleted_at timestamptz
  )
  on conflict (id) do update set
    position = excluded.position,
    reps = excluded.reps,
    duration_seconds = excluded.duration_seconds,
    is_to_failure = excluded.is_to_failure,
    weight = excluded.weight,
    weight_unit = excluded.weight_unit,
    updated_at = excluded.updated_at,
    deleted_at = excluded.deleted_at
  where saved.deleted_at is null
    and (excluded.deleted_at is not null or excluded.updated_at > saved.updated_at);

  insert into gym.workouts as saved
    (id, routine_id, routine_name, started_at, finished_at, created_at, updated_at, deleted_at)
  select id, routine_id, routine_name, started_at, finished_at, created_at, updated_at, deleted_at
  from jsonb_to_recordset(changes -> 'workouts') as change (
    id uuid,
    routine_id uuid,
    routine_name text,
    started_at timestamptz,
    finished_at timestamptz,
    created_at timestamptz,
    updated_at timestamptz,
    deleted_at timestamptz
  )
  on conflict (id) do update set
    updated_at = excluded.updated_at,
    deleted_at = excluded.deleted_at
  where saved.deleted_at is null and excluded.deleted_at is not null;

  insert into gym.workout_exercises
    (id, workout_id, exercise_id, name, type, position, created_at, updated_at)
  select id, workout_id, exercise_id, name, type, position, created_at, updated_at
  from jsonb_to_recordset(changes -> 'workout_exercises') as change (
    id uuid,
    workout_id uuid,
    exercise_id uuid,
    name text,
    type text,
    position integer,
    created_at timestamptz,
    updated_at timestamptz
  )
  on conflict (id) do nothing;

  insert into gym.workout_sets as saved (
    id, workout_exercise_id, position, planned_reps, planned_duration_seconds, is_to_failure,
    planned_weight, weight_unit, reps, duration_seconds, weight, completed_at, corrected_at,
    created_at, updated_at
  )
  select
    id, workout_exercise_id, position, planned_reps, planned_duration_seconds, is_to_failure,
    planned_weight, weight_unit, reps, duration_seconds, weight, completed_at, corrected_at,
    created_at, updated_at
  from jsonb_to_recordset(changes -> 'workout_sets') as change (
    id uuid,
    workout_exercise_id uuid,
    position integer,
    planned_reps integer,
    planned_duration_seconds integer,
    is_to_failure boolean,
    planned_weight numeric,
    weight_unit text,
    reps integer,
    duration_seconds integer,
    weight numeric,
    completed_at timestamptz,
    corrected_at timestamptz,
    created_at timestamptz,
    updated_at timestamptz
  )
  on conflict (id) do update set
    reps = excluded.reps,
    duration_seconds = excluded.duration_seconds,
    weight = excluded.weight,
    completed_at = excluded.completed_at,
    corrected_at = excluded.corrected_at,
    updated_at = excluded.updated_at
  where excluded.corrected_at is not null
    and (saved.corrected_at is null or excluded.corrected_at > saved.corrected_at);
end;
$$;

revoke execute on function gym.push_changes_v8 (jsonb) from public;
grant execute on function gym.push_changes_v8 (jsonb) to authenticated;

-- Like gym.pull_changes_v7, with the mark of the sets to failure.
create function gym.pull_changes_v8(previous_cursor bigint) returns jsonb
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
      (select max(server_seq) from gym.planned_sets),
      (select max(server_seq) from gym.workouts),
      (select max(server_seq) from gym.workout_exercises),
      (select max(server_seq) from gym.workout_sets)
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
        select id, name, type, created_at, updated_at
        from gym.exercises
        where server_seq > previous_cursor
      ) as exercise
    ),
    'routine_exercises', (
      select coalesce(jsonb_agg(routine_exercise), '[]')
      from (
        select id, routine_id, exercise_id, position, rest_seconds, created_at, updated_at,
          deleted_at
        from gym.routine_exercises
        where server_seq > previous_cursor
      ) as routine_exercise
    ),
    'planned_sets', (
      select coalesce(jsonb_agg(planned_set), '[]')
      from (
        select id, routine_exercise_id, position, reps, duration_seconds, is_to_failure, weight,
          weight_unit, created_at, updated_at, deleted_at
        from gym.planned_sets
        where server_seq > previous_cursor
      ) as planned_set
    ),
    'workouts', (
      select coalesce(jsonb_agg(workout), '[]')
      from (
        select id, routine_id, routine_name, started_at, finished_at, created_at, updated_at,
          deleted_at
        from gym.workouts
        where server_seq > previous_cursor
      ) as workout
    ),
    'workout_exercises', (
      select coalesce(jsonb_agg(workout_exercise), '[]')
      from (
        select id, workout_id, exercise_id, name, type, position, created_at, updated_at
        from gym.workout_exercises
        where server_seq > previous_cursor
      ) as workout_exercise
    ),
    'workout_sets', (
      select coalesce(jsonb_agg(workout_set), '[]')
      from (
        select id, workout_exercise_id, position, planned_reps, planned_duration_seconds,
          is_to_failure, planned_weight, weight_unit, reps, duration_seconds, weight, completed_at,
          corrected_at, created_at, updated_at
        from gym.workout_sets
        where server_seq > previous_cursor
      ) as workout_set
    )
  );
$$;

revoke execute on function gym.pull_changes_v8 (bigint) from public;
grant execute on function gym.pull_changes_v8 (bigint) to authenticated;

-- The previous app would save sets without reps or time, and it does not know what they are. Without
-- this function it downloads nothing until it is updated, but it still uploads.
drop function gym.pull_changes_v7(bigint);
