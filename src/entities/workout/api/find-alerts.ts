import type { SQLiteDatabase } from 'expo-sqlite';

import { addSeconds, runInTransaction } from '@/shared/database';

import { PENDING_SETS } from './pending-sets';

export type AlertKind = 'setEnd' | 'restEnd';

export type Alert = { kind: AlertKind; exerciseName: string; date: string };

const SET_REST_END = addSeconds('workouts.stopwatch_ends_at', 'exercises.rest_seconds');

/**
 * The ends that the workout in progress has ahead, or that ended and the user has not seen yet. While
 * the stopwatch runs, they include the rest that will follow its set, because with the app closed
 * nothing can schedule it then. That end replaces any other rest.
 */
export function findAlerts(database: SQLiteDatabase) {
  // In a transaction of its own, so it never reads a change that is still being saved.
  return runInTransaction(database, () =>
    database.getAllAsync<Alert>(
      `SELECT 'restEnd' AS kind, exercises.name AS exerciseName, workouts.rest_ends_at AS date
       FROM workouts
       JOIN workout_exercises AS exercises ON exercises.id = workouts.rest_exercise_id
       WHERE workouts.finished_at IS NULL AND (workouts.stopwatch_ends_at IS NULL
         OR workouts.rest_ends_at < workouts.stopwatch_ends_at)
       UNION ALL
       SELECT 'setEnd', exercises.name, workouts.stopwatch_ends_at
       FROM workouts
       JOIN workout_sets ON workout_sets.id = workouts.stopwatch_set_id
       JOIN workout_exercises AS exercises ON exercises.id = workout_sets.workout_exercise_id
       WHERE workouts.finished_at IS NULL AND workouts.stopwatch_ends_at IS NOT NULL
       UNION ALL
       SELECT 'restEnd', exercises.name, ${SET_REST_END}
       FROM workouts
       JOIN workout_sets ON workout_sets.id = workouts.stopwatch_set_id
       JOIN workout_exercises AS exercises ON exercises.id = workout_sets.workout_exercise_id
       WHERE workouts.finished_at IS NULL AND workouts.stopwatch_ends_at IS NOT NULL
         AND exercises.rest_seconds IS NOT NULL
         AND EXISTS (${PENDING_SETS} AND pending_sets.id <> workouts.stopwatch_set_id)
       ORDER BY date`,
    ),
  );
}
