-- The order of the exercises of a routine can change.
grant update (position) on gym.routine_exercises to authenticated;

-- Like gym.push_changes_v10, with the position of each exercise of a routine, where the newest version of
-- the row wins whole. It has another name because the first one would ignore the position without an
-- error, and the app would take it as saved. gym.pull_changes_v10 already returns it.
create function gym.push_changes_v11(changes jsonb) returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  saved_exercises uuid[];
begin
  perform gym.push_routines(changes -> 'routines');

  -- After gym.push_routines, which waits for the other uploads of the user.
  saved_exercises = array(
    select id
    from gym.workout_exercises
    where id in (
      select workout_exercise_id
      from jsonb_to_recordset(changes -> 'workout_incidents') as change (workout_exercise_id uuid)
    )
  );

  insert into gym.exercises as saved
    (id, name, type, instructions, video_url, notes, created_at, updated_at)
  select id, name, type, instructions, video_url, notes, created_at, updated_at
  from jsonb_to_recordset(changes -> 'exercises') as change (
    id uuid,
    name text,
    type text,
    instructions text,
    video_url text,
    notes text,
    created_at timestamptz,
    updated_at timestamptz
  )
  on conflict (id) do update set
    instructions = excluded.instructions,
    video_url = excluded.video_url,
    notes = excluded.notes,
    updated_at = excluded.updated_at
  where excluded.updated_at > saved.updated_at;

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
    position = excluded.position,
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

  insert into gym.workout_incidents
    (id, workout_exercise_id, reason, notes, created_at, updated_at)
  select id, workout_exercise_id, reason, notes, created_at, updated_at
  from jsonb_to_recordset(changes -> 'workout_incidents') as change (
    id uuid,
    workout_exercise_id uuid,
    reason text,
    notes text,
    created_at timestamptz,
    updated_at timestamptz
  )
  where workout_exercise_id <> all (saved_exercises);
end;
$$;

revoke execute on function gym.push_changes_v11 (jsonb) from public;
grant execute on function gym.push_changes_v11 (jsonb) to authenticated;
