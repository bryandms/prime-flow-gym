import type { SQLiteDatabase } from 'expo-sqlite';

import { countSecondsDone } from '../model/stopwatch-time';
import { replaceRest } from './replace-rest';

/** The one that counts a set of the workout in progress. */
export type Stopwatch = {
  setId: string;
  /** In seconds. The longest time in a set to failure, which has no target. */
  target: number;
  /** What the set is done with. */
  weight: number | null;
  /** Null while it is paused. */
  endsAt: string | null;
  /** Null while it runs. */
  millisecondsLeft: number | null;
};

/** With the mark of its set, which makes it count up on the screen. */
export type ShownStopwatch = Stopwatch & { isToFailure: boolean };

export type StopwatchRow = {
  stopwatchSetId: string | null;
  stopwatchTarget: number;
  stopwatchWeight: number | null;
  stopwatchEndsAt: string | null;
  stopwatchMillisecondsLeft: number | null;
};

/** For a query on `workouts`. */
export const STOPWATCH_COLUMNS = `
  stopwatch_set_id AS stopwatchSetId, stopwatch_target_seconds AS stopwatchTarget,
  stopwatch_weight AS stopwatchWeight, stopwatch_ends_at AS stopwatchEndsAt,
  stopwatch_milliseconds_left AS stopwatchMillisecondsLeft`;

export function toStopwatch(row: StopwatchRow): Stopwatch | null {
  if (row.stopwatchSetId === null) return null;
  return {
    setId: row.stopwatchSetId,
    target: row.stopwatchTarget,
    weight: row.stopwatchWeight,
    endsAt: row.stopwatchEndsAt,
    millisecondsLeft: row.stopwatchMillisecondsLeft,
  };
}

/** Null without one, or if the workout is not in progress. */
export async function findStopwatch(database: SQLiteDatabase, workoutId: string) {
  const row = await database.getFirstAsync<StopwatchRow>(
    `SELECT ${STOPWATCH_COLUMNS} FROM workouts WHERE id = ? AND finished_at IS NULL`,
    [workoutId],
  );
  return row && toStopwatch(row);
}

/**
 * For a transaction. Saves the set with the time done, in the unit chosen for its exercise, removes the
 * stopwatch and starts the rest. Returns whether there is a rest.
 */
export async function completeStopwatch(database: SQLiteDatabase, workoutId: string) {
  const stopwatch = await findStopwatch(database, workoutId);
  if (!stopwatch) return false;

  const now = new Date().toISOString();
  // It can have ended before, with the app closed.
  const completedAt = stopwatch.endsAt !== null && stopwatch.endsAt < now ? stopwatch.endsAt : now;
  await database.runAsync(
    `UPDATE workout_sets
     SET duration_seconds = $duration, weight = $weight,
       weight_unit = coalesce(
         (SELECT chosen_unit FROM workout_exercises WHERE id = workout_exercise_id), weight_unit
       ),
       completed_at = $completedAt, updated_at = $now
     WHERE id = $setId`,
    {
      $setId: stopwatch.setId,
      $duration: countSecondsDone(stopwatch),
      $weight: stopwatch.weight,
      $completedAt: completedAt,
      $now: now,
    },
  );
  await database.runAsync(
    `UPDATE workouts
     SET stopwatch_set_id = NULL, stopwatch_target_seconds = NULL, stopwatch_weight = NULL,
       stopwatch_ends_at = NULL, stopwatch_milliseconds_left = NULL
     WHERE id = ?`,
    [workoutId],
  );
  return replaceRest(database, { workoutId, setId: stopwatch.setId, completedAt });
}
