-- How far ahead the clock of the phone was when it sent the date. Null if it is not known: the date came
-- without it, or the clock was moved back before the upload.
alter table gym.limited_dates add column clock_lead interval;

-- The right date of a changed row, which is in the column date_name, from a phone whose clock is ahead by
-- phone_lead. A date sent again gets the same one.
create function gym.correct_date(changed_row jsonb, date_name text, phone_lead interval)
returns timestamptz
language plpgsql
set search_path = ''
as $$
declare
  changed_row_id uuid = changed_row ->> 'id';
  date_sent timestamptz = changed_row ->> date_name;
  first_given_date timestamptz;
  previous_date timestamptz;
  next_date timestamptz;
  corrected_date timestamptz;
  ordered_date timestamptz;
begin
  select given_date into first_given_date
  from gym.limited_dates
  where user_id = auth.uid() and row_id = changed_row_id and sent_date = date_sent;
  if found then
    return first_given_date;
  end if;
  if date_sent is null or phone_lead <= interval '0' then
    return date_sent;
  end if;

  -- The phone cannot date an edit after the time at which it sends it, so its clock was moved back in
  -- between. Its lead says nothing about this date, which is limited and never orders others.
  if date_sent - phone_lead > now() then
    phone_lead = null;
  end if;

  -- A slow upload gives later dates, so the edits of a phone keep the order in which it made them. A
  -- different lead is from another phone, whose dates cannot be compared. Two leads under a minute can
  -- also be from different phones, and nothing was corrected, so their dates do not need it.
  select
    max(given_date) filter (where sent_date < date_sent),
    min(given_date) filter (where sent_date > date_sent)
  into previous_date, next_date
  from gym.limited_dates
  where user_id = auth.uid()
    and row_id = changed_row_id
    and clock_lead > phone_lead - interval '1 minute'
    and clock_lead < phone_lead + interval '1 minute'
    and greatest(clock_lead, phone_lead) >= interval '1 minute';

  -- Under a minute, the lead looks the same as the time of a slow upload, so only future dates change.
  corrected_date = case
    when phone_lead >= interval '1 minute' then least(date_sent - phone_lead, now())
    else least(date_sent, now())
  end;
  ordered_date = least(
    greatest(corrected_date, previous_date + interval '1 millisecond'),
    next_date
  );
  insert into gym.limited_dates (user_id, row_id, sent_date, given_date, clock_lead)
  values (auth.uid(), changed_row_id, date_sent, ordered_date, phone_lead);
  return ordered_date;
end;
$$;

revoke execute on function gym.correct_date (jsonb, text, interval) from public;
grant execute on function gym.correct_date (jsonb, text, interval) to authenticated;

-- The same rows, with the right dates of their edits, deletions and corrections.
create function gym.correct_dates(changed_rows jsonb, phone_lead interval) returns jsonb
language sql
set search_path = ''
as $$
  select coalesce(
    jsonb_agg(
      changed_row || jsonb_strip_nulls(
        jsonb_build_object(
          'updated_at', gym.correct_date(changed_row, 'updated_at', phone_lead),
          'deleted_at', gym.correct_date(changed_row, 'deleted_at', phone_lead),
          'corrected_at', gym.correct_date(changed_row, 'corrected_at', phone_lead)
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
  phone_lead interval = phone_time - now();
begin
  -- The one of gym.push_routines, before reading the dates that another upload may be saving.
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text, 0));

  perform gym.push_changes_v11(
    changes || jsonb_build_object(
      'routines', gym.correct_dates(changes -> 'routines', phone_lead),
      'exercises', gym.correct_dates(changes -> 'exercises', phone_lead),
      'routine_exercises', gym.correct_dates(changes -> 'routine_exercises', phone_lead),
      'planned_sets', gym.correct_dates(changes -> 'planned_sets', phone_lead),
      'workouts', gym.correct_dates(changes -> 'workouts', phone_lead),
      'workout_sets', gym.correct_dates(changes -> 'workout_sets', phone_lead)
    )
  );
end;
$$;

revoke execute on function gym.push_changes_v12 (jsonb, timestamptz) from public;
grant execute on function gym.push_changes_v12 (jsonb, timestamptz) to authenticated;

-- The triggers limit the dates again when the rows are saved. One given by gym.correct_date stays, also
-- when it is a moment later than the time of the server to keep the order of two edits.
create or replace function gym.limit_date(owner_id uuid, changed_row_id uuid, date_sent timestamptz)
returns timestamptz
language plpgsql
set search_path = ''
as $$
declare
  first_given_date timestamptz;
begin
  perform from gym.limited_dates
  where user_id = owner_id and row_id = changed_row_id and given_date = date_sent;
  if found then
    return date_sent;
  end if;

  select given_date into first_given_date
  from gym.limited_dates
  where user_id = owner_id and row_id = changed_row_id and sent_date = date_sent;
  if found then
    return first_given_date;
  end if;
  if date_sent is null or date_sent <= now() then
    return date_sent;
  end if;

  insert into gym.limited_dates (user_id, row_id, sent_date, given_date)
  values (owner_id, changed_row_id, date_sent, now());
  return now();
end;
$$;
