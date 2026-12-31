import type { SQLiteDatabase } from 'expo-sqlite';

import { runInTransaction } from '@/shared/database';

import { PENDING_SETS } from './pending-sets';

export async function endRest(database: SQLiteDatabase, workoutId: string) {
  await runInTransaction(database, () => clearRest(database, workoutId));
}

/** For a transaction that also does something else. */
export function clearRest(database: SQLiteDatabase, workoutId: string) {
  return database.runAsync(
    `UPDATE workouts
     SET rest_exercise_id = NULL, rest_ends_at = NULL
     WHERE id = ? AND rest_ends_at IS NOT NULL`,
    [workoutId],
  );
}

/**
 * For the transaction that removes a set of that exercise. There is nothing to rest for when it was
 * the last pending set of the workout.
 */
export async function endRestWithoutPendingSets(
  database: SQLiteDatabase,
  workoutExerciseId: string,
) {
  await database.runAsync(
    `UPDATE workouts
     SET rest_exercise_id = NULL, rest_ends_at = NULL
     WHERE id = (SELECT workout_id FROM workout_exercises WHERE id = ?)
       AND rest_ends_at IS NOT NULL AND NOT EXISTS (${PENDING_SETS})`,
    [workoutExerciseId],
  );
}
