-- The default is for the exercises that were already saved, and for the ones of older apps, which do
-- not send a type.
alter table gym.exercises
  add column type text not null default 'reps' check (type in ('reps', 'time', 'cardio'));

alter table gym.workout_exercises
  add column type text not null default 'reps' check (type in ('reps', 'time', 'cardio'));

-- A set has reps or a time, up to 9:59:59.
alter table gym.planned_sets
  alter column reps drop not null,
  add column duration_seconds integer check (duration_seconds between 1 and 35999),
  add check (num_nonnulls(reps, duration_seconds) = 1);

alter table gym.workout_sets
  alter column planned_reps drop not null,
  add column planned_duration_seconds integer
    check (planned_duration_seconds between 1 and 35999),
  add column duration_seconds integer check (duration_seconds between 1 and 35999),
  add check (num_nonnulls(planned_reps, planned_duration_seconds) = 1),
  -- One that was not done has no results.
  add check (num_nonnulls(reps, duration_seconds) = num_nonnulls(completed_at));

grant update (duration_seconds) on gym.planned_sets, gym.workout_sets to authenticated;

-- Like gym.push_changes_v6, with the type of each exercise and the time of each set. It has another
-- name because the first one would ignore the type without an error, and the app would take it as
-- saved.
create function gym.push_changes_v7(changes jsonb) returns void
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
    id, routine_exercise_id, position, reps, duration_seconds, weight, weight_unit, created_at,
    updated_at, deleted_at
  )
  select
    id, routine_exercise_id, position, reps, duration_seconds, weight, weight_unit, created_at,
    updated_at, deleted_at
  from jsonb_to_recordset(changes -> 'planned_sets') as change (
    id uuid,
    routine_exercise_id uuid,
    position integer,
    reps integer,
    duration_seconds integer,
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
    id, workout_exercise_id, position, planned_reps, planned_duration_seconds, planned_weight,
    weight_unit, reps, duration_seconds, weight, completed_at, corrected_at, created_at, updated_at
  )
  select
    id, workout_exercise_id, position, planned_reps, planned_duration_seconds, planned_weight,
    weight_unit, reps, duration_seconds, weight, completed_at, corrected_at, created_at, updated_at
  from jsonb_to_recordset(changes -> 'workout_sets') as change (
    id uuid,
    workout_exercise_id uuid,
    position integer,
    planned_reps integer,
    planned_duration_seconds integer,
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

revoke execute on function gym.push_changes_v7 (jsonb) from public;
grant execute on function gym.push_changes_v7 (jsonb) to authenticated;

-- Like gym.pull_changes_v6, with the type of each exercise and the time of each set. It has another
-- name because older apps cannot save a set without reps.
create function gym.pull_changes_v7(previous_cursor bigint) returns jsonb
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
        select id, routine_exercise_id, position, reps, duration_seconds, weight, weight_unit,
          created_at, updated_at, deleted_at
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
          planned_weight, weight_unit, reps, duration_seconds, weight, completed_at, corrected_at,
          created_at, updated_at
        from gym.workout_sets
        where server_seq > previous_cursor
      ) as workout_set
    )
  );
$$;

revoke execute on function gym.pull_changes_v7 (bigint) from public;
grant execute on function gym.pull_changes_v7 (bigint) to authenticated;
