-- Names and planned values are copies, so changes to the routine never reach them. Only finished
-- workouts are backed up, so all of them have an end date.
create table gym.workouts (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id),
  routine_id uuid not null,
  routine_name text not null,
  started_at timestamptz not null,
  finished_at timestamptz not null,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  server_seq bigint not null,
  unique (id, user_id),
  foreign key (routine_id, user_id) references gym.routines (id, user_id)
);

create table gym.workout_exercises (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id),
  workout_id uuid not null,
  exercise_id uuid not null,
  name text not null,
  position integer not null,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  server_seq bigint not null,
  unique (id, user_id),
  foreign key (workout_id, user_id) references gym.workouts (id, user_id),
  foreign key (exercise_id, user_id) references gym.exercises (id, user_id)
);

-- The reps, the weight and the date are null in the sets that were not done.
create table gym.workout_sets (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id),
  workout_exercise_id uuid not null,
  position integer not null,
  planned_reps integer not null,
  planned_weight numeric,
  weight_unit text not null,
  reps integer,
  weight numeric,
  completed_at timestamptz,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  server_seq bigint not null,
  foreign key (workout_exercise_id, user_id) references gym.workout_exercises (id, user_id)
);

alter table gym.workouts enable row level security;
alter table gym.workout_exercises enable row level security;
alter table gym.workout_sets enable row level security;

-- Without update: these rows cannot be changed yet.
grant select, insert on gym.workouts, gym.workout_exercises, gym.workout_sets to authenticated;

create policy "Read own workouts" on gym.workouts
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Add own workouts" on gym.workouts
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Read own workout exercises" on gym.workout_exercises
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Add own workout exercises" on gym.workout_exercises
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Read own workout sets" on gym.workout_sets
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Add own workout sets" on gym.workout_sets
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create trigger number_change
  before insert or update on gym.workouts
  for each row execute function gym.number_change();

create trigger number_change
  before insert or update on gym.workout_exercises
  for each row execute function gym.number_change();

create trigger number_change
  before insert or update on gym.workout_sets
  for each row execute function gym.number_change();

-- Like gym.push_changes_v3, but also adds workouts: a repeated one is ignored. It has another name
-- because the first one would ignore them without an error, and the app would take them as saved.
create function gym.push_changes_v4(changes jsonb) returns void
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

  insert into gym.workouts
    (id, routine_id, routine_name, started_at, finished_at, created_at, updated_at)
  select id, routine_id, routine_name, started_at, finished_at, created_at, updated_at
  from jsonb_to_recordset(changes -> 'workouts') as change (
    id uuid,
    routine_id uuid,
    routine_name text,
    started_at timestamptz,
    finished_at timestamptz,
    created_at timestamptz,
    updated_at timestamptz
  )
  on conflict (id) do nothing;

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

  insert into gym.workout_sets (
    id, workout_exercise_id, position, planned_reps, planned_weight, weight_unit, reps, weight,
    completed_at, created_at, updated_at
  )
  select
    id, workout_exercise_id, position, planned_reps, planned_weight, weight_unit, reps, weight,
    completed_at, created_at, updated_at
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
    created_at timestamptz,
    updated_at timestamptz
  )
  on conflict (id) do nothing;
end;
$$;

revoke execute on function gym.push_changes_v4 (jsonb) from public;
grant execute on function gym.push_changes_v4 (jsonb) to authenticated;

-- Like gym.pull_changes_v3, with the workouts.
create function gym.pull_changes_v4(previous_cursor bigint) returns jsonb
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
        select id, routine_id, routine_name, started_at, finished_at, created_at, updated_at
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
          weight, completed_at, created_at, updated_at
        from gym.workout_sets
        where server_seq > previous_cursor
      ) as workout_set
    )
  );
$$;

revoke execute on function gym.pull_changes_v4 (bigint) from public;
grant execute on function gym.pull_changes_v4 (bigint) to authenticated;
