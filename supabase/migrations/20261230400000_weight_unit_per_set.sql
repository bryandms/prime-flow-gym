alter table gym.planned_sets add column weight_unit text;

update gym.planned_sets
set weight_unit = routine_exercises.weight_unit
from gym.routine_exercises
where routine_exercises.id = planned_sets.routine_exercise_id;

alter table gym.planned_sets alter column weight_unit set not null;

-- The app no longer uses it. It stays so no data is deleted.
alter table gym.routine_exercises alter column weight_unit drop not null;

grant update (weight_unit) on gym.planned_sets to authenticated;

-- Like gym.push_changes_v2, but each set has its own unit, so the newest version of a set wins with
-- its weight and its unit.
create function gym.push_changes_v3(changes jsonb) returns void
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
end;
$$;

revoke execute on function gym.push_changes_v3 (jsonb) from public;
grant execute on function gym.push_changes_v3 (jsonb) to authenticated;

-- Like gym.pull_changes_v2, with the unit in each set instead of in its exercise.
create function gym.pull_changes_v3(previous_cursor bigint) returns jsonb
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
    )
  );
$$;

revoke execute on function gym.pull_changes_v3 (bigint) from public;
grant execute on function gym.pull_changes_v3 (bigint) to authenticated;

-- Older apps do not know the unit of each set, so they would still mix a weight with the unit of
-- another device. Without these functions their changes stay pending until the app is updated.
-- gym.push_routines stays, because gym.push_changes_v3 uses it.
drop function gym.push_changes(jsonb);
drop function gym.push_changes_v2(jsonb);
drop function gym.pull_changes();
drop function gym.pull_changes_v2(bigint);
