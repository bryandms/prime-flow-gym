alter table gym.workouts add column deleted_at timestamptz;

-- The date of the last correction, only in the sets corrected after their workout finished.
alter table gym.workout_sets add column corrected_at timestamptz;

-- Only what a deletion or a correction changes.
grant update (updated_at, deleted_at) on gym.workouts to authenticated;
grant update (reps, weight, completed_at, corrected_at, updated_at)
  on gym.workout_sets to authenticated;

create policy "Change own workouts" on gym.workouts
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Change own workout sets" on gym.workout_sets
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create trigger limit_future_dates
  before insert or update on gym.workouts
  for each row execute function gym.limit_future_dates();

-- A phone with its clock ahead would otherwise win over every later correction.
create function gym.limit_future_corrections() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = least(new.updated_at, now());
  new.corrected_at =
    case when new.corrected_at is not null then least(new.corrected_at, now()) end;
  return new;
end;
$$;

create trigger limit_future_corrections
  before insert or update on gym.workout_sets
  for each row execute function gym.limit_future_corrections();

-- Like gym.push_changes_v4, but a workout can also be deleted, which always wins, and its sets can be
-- corrected: the newest correction of each one wins. A set without one never replaces another, because
-- it comes from a restored phone that finished the same workout again. It has another name because
-- the first one would ignore these changes without an error, and the app would take them as saved.
create function gym.push_changes_v5(changes jsonb) returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  perform gym.push_routines(changes -> 'routines');

  insert into gym.exercises (id, name, created_at, updated_at)
  select id, name, created_at, updated_at
  from jsonb_to_recordset(changes -> 'exercises') as change (
    id uuid,
    name text,
    created_at timestamptz,
    updated_at timestamptz
  )
  on conflict (id) do nothing;

  insert into gym.routine_exercises as saved
    (id, routine_id, exercise_id, position, created_at, updated_at, deleted_at)
  select id, routine_id, exercise_id, position, created_at, updated_at, deleted_at
  from jsonb_to_recordset(changes -> 'routine_exercises') as change (
    id uuid,
    routine_id uuid,
    exercise_id uuid,
    position integer,
    created_at timestamptz,
    updated_at timestamptz,
    deleted_at timestamptz
  )
  on conflict (id) do update set
    updated_at = excluded.updated_at,
    deleted_at = excluded.deleted_at
  where saved.deleted_at is null
    and (excluded.deleted_at is not null or excluded.updated_at > saved.updated_at);

  insert into gym.planned_sets as saved (
    id, routine_exercise_id, position, reps, weight, weight_unit, created_at, updated_at, deleted_at
  )
  select
    id, routine_exercise_id, position, reps, weight, weight_unit, created_at, updated_at, deleted_at
  from jsonb_to_recordset(changes -> 'planned_sets') as change (
    id uuid,
    routine_exercise_id uuid,
    position integer,
    reps integer,
    weight numeric,
    weight_unit text,
    created_at timestamptz,
    updated_at timestamptz,
    deleted_at timestamptz
  )
  on conflict (id) do update set
    position = excluded.position,
    reps = excluded.reps,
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
    (id, workout_id, exercise_id, name, position, created_at, updated_at)
  select id, workout_id, exercise_id, name, position, created_at, updated_at
  from jsonb_to_recordset(changes -> 'workout_exercises') as change (
    id uuid,
    workout_id uuid,
    exercise_id uuid,
    name text,
    position integer,
    created_at timestamptz,
    updated_at timestamptz
  )
  on conflict (id) do nothing;

  insert into gym.workout_sets as saved (
    id, workout_exercise_id, position, planned_reps, planned_weight, weight_unit, reps, weight,
    completed_at, corrected_at, created_at, updated_at
  )
  select
    id, workout_exercise_id, position, planned_reps, planned_weight, weight_unit, reps, weight,
    completed_at, corrected_at, created_at, updated_at
  from jsonb_to_recordset(changes -> 'workout_sets') as change (
    id uuid,
    workout_exercise_id uuid,
    position integer,
    planned_reps integer,
    planned_weight numeric,
    weight_unit text,
    reps integer,
    weight numeric,
    completed_at timestamptz,
    corrected_at timestamptz,
    created_at timestamptz,
    updated_at timestamptz
  )
  on conflict (id) do update set
    reps = excluded.reps,
    weight = excluded.weight,
    completed_at = excluded.completed_at,
    corrected_at = excluded.corrected_at,
    updated_at = excluded.updated_at
  where excluded.corrected_at is not null
    and (saved.corrected_at is null or excluded.corrected_at > saved.corrected_at);
end;
$$;

revoke execute on function gym.push_changes_v5 (jsonb) from public;
grant execute on function gym.push_changes_v5 (jsonb) to authenticated;

-- Like gym.pull_changes_v4, with the dates of deletions and corrections.
create function gym.pull_changes_v5(previous_cursor bigint) returns jsonb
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
        select id, name, created_at, updated_at
        from gym.exercises
        where server_seq > previous_cursor
      ) as exercise
    ),
    'routine_exercises', (
      select coalesce(jsonb_agg(routine_exercise), '[]')
      from (
        select id, routine_id, exercise_id, position, created_at, updated_at, deleted_at
        from gym.routine_exercises
        where server_seq > previous_cursor
      ) as routine_exercise
    ),
    'planned_sets', (
      select coalesce(jsonb_agg(planned_set), '[]')
      from (
        select id, routine_exercise_id, position, reps, weight, weight_unit, created_at, updated_at,
          deleted_at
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
        select id, workout_id, exercise_id, name, position, created_at, updated_at
        from gym.workout_exercises
        where server_seq > previous_cursor
      ) as workout_exercise
    ),
    'workout_sets', (
      select coalesce(jsonb_agg(workout_set), '[]')
      from (
        select id, workout_exercise_id, position, planned_reps, planned_weight, weight_unit, reps,
          weight, completed_at, corrected_at, created_at, updated_at
        from gym.workout_sets
        where server_seq > previous_cursor
      ) as workout_set
    )
  );
$$;

revoke execute on function gym.pull_changes_v5 (bigint) from public;
grant execute on function gym.pull_changes_v5 (bigint) to authenticated;
