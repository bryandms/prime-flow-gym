-- The tables below include user_id in their references, so a row cannot point to one of another
-- user. Each reference needs a unique constraint with the same columns.
alter table gym.routines add unique (id, user_id);

create table gym.exercises (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id),
  name text not null,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  unique (id, user_id)
);

create table gym.routine_exercises (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id),
  routine_id uuid not null,
  exercise_id uuid not null,
  position integer not null,
  weight_unit text not null,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  unique (id, user_id),
  foreign key (routine_id, user_id) references gym.routines (id, user_id),
  foreign key (exercise_id, user_id) references gym.exercises (id, user_id)
);

create table gym.planned_sets (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id),
  routine_exercise_id uuid not null,
  position integer not null,
  reps integer not null,
  weight numeric,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  foreign key (routine_exercise_id, user_id) references gym.routine_exercises (id, user_id)
);

alter table gym.exercises enable row level security;
alter table gym.routine_exercises enable row level security;
alter table gym.planned_sets enable row level security;

-- Without update: these rows cannot be changed yet.
grant select, insert on gym.exercises, gym.routine_exercises, gym.planned_sets to authenticated;

create policy "Read own exercises" on gym.exercises
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Add own exercises" on gym.exercises
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Read own routine exercises" on gym.routine_exercises
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Add own routine exercises" on gym.routine_exercises
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Read own planned sets" on gym.planned_sets
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Add own planned sets" on gym.planned_sets
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

-- Saves a batch with rows of every table, or nothing if any of them fails. Parents go first.
-- Routines follow the rules of gym.push_routines, which also makes each user save one batch at a
-- time. The other rows are only added: a repeated one is ignored.
create function gym.push_changes(changes jsonb) returns void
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

  insert into gym.routine_exercises
    (id, routine_id, exercise_id, position, weight_unit, created_at, updated_at)
  select id, routine_id, exercise_id, position, weight_unit, created_at, updated_at
  from jsonb_to_recordset(changes -> 'routine_exercises') as change (
    id uuid,
    routine_id uuid,
    exercise_id uuid,
    position integer,
    weight_unit text,
    created_at timestamptz,
    updated_at timestamptz
  )
  on conflict (id) do nothing;

  insert into gym.planned_sets
    (id, routine_exercise_id, position, reps, weight, created_at, updated_at)
  select id, routine_exercise_id, position, reps, weight, created_at, updated_at
  from jsonb_to_recordset(changes -> 'planned_sets') as change (
    id uuid,
    routine_exercise_id uuid,
    position integer,
    reps integer,
    weight numeric,
    created_at timestamptz,
    updated_at timestamptz
  )
  on conflict (id) do nothing;
end;
$$;

revoke execute on function gym.push_changes (jsonb) from public;
grant execute on function gym.push_changes (jsonb) to authenticated;

-- Returns everything the user has, also deleted routines, as one value: the row limit of the API
-- does not apply to it, and a single query cannot miss rows saved meanwhile. Row level security
-- leaves out the rows of other users.
create function gym.pull_changes() returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select jsonb_build_object(
    'routines', (
      select coalesce(jsonb_agg(routine), '[]')
      from (
        select id, name, is_available, created_at, updated_at, deleted_at
        from gym.routines
      ) as routine
    ),
    'exercises', (
      select coalesce(jsonb_agg(exercise), '[]')
      from (select id, name, created_at, updated_at from gym.exercises) as exercise
    ),
    'routine_exercises', (
      select coalesce(jsonb_agg(routine_exercise), '[]')
      from (
        select id, routine_id, exercise_id, position, weight_unit, created_at, updated_at
        from gym.routine_exercises
      ) as routine_exercise
    ),
    'planned_sets', (
      select coalesce(jsonb_agg(planned_set), '[]')
      from (
        select id, routine_exercise_id, position, reps, weight, created_at, updated_at
        from gym.planned_sets
      ) as planned_set
    )
  );
$$;

revoke execute on function gym.pull_changes () from public;
grant execute on function gym.pull_changes () to authenticated;
