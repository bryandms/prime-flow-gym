import type { SQLiteDatabase } from 'expo-sqlite';

import { PENDING_SETS, clearRest } from '@/entities/workout';
import { runInTransaction } from '@/shared/database';

export async function endRest(database: SQLiteDatabase, workoutId: string) {
  await runInTransaction(database, () => clearRest(database, workoutId));
}

/**
 * For the transaction that removes a set of that exercise, or skips it. There is nothing to rest for
 * without pending sets in the workout.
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
