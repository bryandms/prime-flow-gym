-- Why an exercise of a workout was skipped. Each one has one at most, with the same id as the exercise.
create table gym.workout_incidents (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id),
  workout_exercise_id uuid not null unique,
  reason text not null check (reason in ('out_of_service', 'equipment_busy', 'not_done', 'other')),
  notes text check (char_length(notes) <= 500),
  created_at timestamptz not null,
  updated_at timestamptz not null,
  server_seq bigint not null,
  foreign key (workout_exercise_id, user_id) references gym.workout_exercises (id, user_id)
);

alter table gym.workout_incidents enable row level security;

-- Without update: these rows never change.
grant select, insert on gym.workout_incidents to authenticated;

create policy "Read own workout incidents" on gym.workout_incidents
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Add own workout incidents" on gym.workout_incidents
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create trigger number_change
  before insert or update on gym.workout_incidents
  for each row execute function gym.number_change();

-- Like gym.push_changes_v8, with the incidents. One is only added together with its exercise: a restored
-- phone can finish again a workout that was already saved, and it must not skip its exercises. It has
-- another name because the first one would ignore the incidents without an error, and the app would take
-- them as saved.
create function gym.push_changes_v9(changes jsonb) returns void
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

revoke execute on function gym.push_changes_v9 (jsonb) from public;
grant execute on function gym.push_changes_v9 (jsonb) to authenticated;

-- Like gym.pull_changes_v8, with the incidents. The previous app does not ask for them, so it shows a
-- skipped exercise as not done.
create function gym.pull_changes_v9(previous_cursor bigint) returns jsonb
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
      (select max(server_seq) from gym.workout_sets),
      (select max(server_seq) from gym.workout_incidents)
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
    ),
    'workout_incidents', (
      select coalesce(jsonb_agg(workout_incident), '[]')
      from (
        select id, workout_exercise_id, reason, notes, created_at, updated_at
        from gym.workout_incidents
        where server_seq > previous_cursor
      ) as workout_incident
    )
  );
$$;

revoke execute on function gym.pull_changes_v9 (bigint) from public;
grant execute on function gym.pull_changes_v9 (bigint) to authenticated;
