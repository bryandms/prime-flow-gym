alter table gym.routine_exercises add column deleted_at timestamptz;
alter table gym.planned_sets add column deleted_at timestamptz;

-- Only what the app changes.
grant update (weight_unit, updated_at, deleted_at) on gym.routine_exercises to authenticated;
grant update (position, reps, weight, updated_at, deleted_at) on gym.planned_sets to authenticated;

create policy "Change own routine exercises" on gym.routine_exercises
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Change own planned sets" on gym.planned_sets
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create trigger limit_future_dates
  before insert or update on gym.routine_exercises
  for each row execute function gym.limit_future_dates();

create trigger limit_future_dates
  before insert or update on gym.planned_sets
  for each row execute function gym.limit_future_dates();

update gym.routine_exercises set updated_at = now() where updated_at > now();
update gym.planned_sets set updated_at = now() where updated_at > now();

-- Like gym.push_changes, but exercises of a routine and their sets can also change: the newest
-- version of each one wins, and a deletion always wins. It has another name because the first one
-- would ignore these changes without an error, and the app would take them as saved.
create function gym.push_changes_v2(changes jsonb) returns void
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
    (id, routine_id, exercise_id, position, weight_unit, created_at, updated_at, deleted_at)
  select id, routine_id, exercise_id, position, weight_unit, created_at, updated_at, deleted_at
  from jsonb_to_recordset(changes -> 'routine_exercises') as change (
    id uuid,
    routine_id uuid,
    exercise_id uuid,
    position integer,
    weight_unit text,
    created_at timestamptz,
    updated_at timestamptz,
    deleted_at timestamptz
  )
  on conflict (id) do update set
    weight_unit = excluded.weight_unit,
    updated_at = excluded.updated_at,
    deleted_at = excluded.deleted_at
  where saved.deleted_at is null
    and (excluded.deleted_at is not null or excluded.updated_at > saved.updated_at);

  insert into gym.planned_sets as saved
    (id, routine_exercise_id, position, reps, weight, created_at, updated_at, deleted_at)
  select id, routine_exercise_id, position, reps, weight, created_at, updated_at, deleted_at
  from jsonb_to_recordset(changes -> 'planned_sets') as change (
    id uuid,
    routine_exercise_id uuid,
    position integer,
    reps integer,
    weight numeric,
    created_at timestamptz,
    updated_at timestamptz,
    deleted_at timestamptz
  )
  on conflict (id) do update set
    position = excluded.position,
    reps = excluded.reps,
    weight = excluded.weight,
    updated_at = excluded.updated_at,
    deleted_at = excluded.deleted_at
  where saved.deleted_at is null
    and (excluded.deleted_at is not null or excluded.updated_at > saved.updated_at);
end;
$$;

revoke execute on function gym.push_changes_v2 (jsonb) from public;
grant execute on function gym.push_changes_v2 (jsonb) to authenticated;

-- The same as before, with the deletion date of the exercises of a routine and their sets.
create or replace function gym.pull_changes() returns jsonb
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
        select id, routine_id, exercise_id, position, weight_unit, created_at, updated_at, deleted_at
        from gym.routine_exercises
      ) as routine_exercise
    ),
    'planned_sets', (
      select coalesce(jsonb_agg(planned_set), '[]')
      from (
        select id, routine_exercise_id, position, reps, weight, created_at, updated_at, deleted_at
        from gym.planned_sets
      ) as planned_set
    )
  );
$$;
