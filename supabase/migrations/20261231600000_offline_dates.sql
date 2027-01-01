-- The right date of an edit, from a phone whose clock is ahead by clock_lead.
create function gym.correct_date(date_sent timestamptz, clock_lead interval) returns timestamptz
language plpgsql
set search_path = ''
as $$
begin
  if date_sent is null or clock_lead <= interval '0' then
    return date_sent;
  end if;
  return date_sent - clock_lead;
end;
$$;

revoke execute on function gym.correct_date (timestamptz, interval) from public;
grant execute on function gym.correct_date (timestamptz, interval) to authenticated;

-- The same rows, with the right dates of their edits, deletions and corrections.
create function gym.correct_dates(changed_rows jsonb, clock_lead interval) returns jsonb
language sql
set search_path = ''
as $$
  select coalesce(
    jsonb_agg(
      changed_row || jsonb_strip_nulls(
        jsonb_build_object(
          'updated_at',
          gym.correct_date((changed_row ->> 'updated_at')::timestamptz, clock_lead),
          'deleted_at',
          gym.correct_date((changed_row ->> 'deleted_at')::timestamptz, clock_lead),
          'corrected_at',
          gym.correct_date((changed_row ->> 'corrected_at')::timestamptz, clock_lead)
        )
      )
    ),
    '[]'
  )
  from jsonb_array_elements(changed_rows) as changed_row;
$$;

revoke execute on function gym.correct_dates (jsonb, interval) from public;
grant execute on function gym.correct_dates (jsonb, interval) to authenticated;

-- Like gym.push_changes_v11, with the time of the phone when it sends them. If its clock is ahead, an edit
-- made offline gets the date when it was really made, so it does not win over a later one. It has another
-- name because the first one does not accept the time.
create function gym.push_changes_v12(changes jsonb, phone_time timestamptz) returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  -- The time that the upload took makes it look smaller.
  clock_lead interval = phone_time - now();
begin
  perform gym.push_changes_v11(
    changes || jsonb_build_object(
      'routines', gym.correct_dates(changes -> 'routines', clock_lead),
      'exercises', gym.correct_dates(changes -> 'exercises', clock_lead),
      'routine_exercises', gym.correct_dates(changes -> 'routine_exercises', clock_lead),
      'planned_sets', gym.correct_dates(changes -> 'planned_sets', clock_lead),
      'workouts', gym.correct_dates(changes -> 'workouts', clock_lead),
      'workout_sets', gym.correct_dates(changes -> 'workout_sets', clock_lead)
    )
  );
end;
$$;

revoke execute on function gym.push_changes_v12 (jsonb, timestamptz) from public;
grant execute on function gym.push_changes_v12 (jsonb, timestamptz) to authenticated;
