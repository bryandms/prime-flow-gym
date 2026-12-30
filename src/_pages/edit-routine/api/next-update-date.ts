/**
 * SQL for the date of a change made at `$now`. The backup keeps the newest version, so it is always
 * later than the previous date, even if the clock of the phone was moved back.
 */
export const NEXT_UPDATE_DATE =
  "max($now, strftime('%Y-%m-%dT%H:%M:%fZ', updated_at, '+0.001 seconds'))";
