import type { SQLiteDatabase } from 'expo-sqlite';

import { addSeconds, runInTransaction } from '@/shared/database';

/**
 * Starts the rest of the exercise of that set, which was just completed. There is none without rest
 * time or after the last pending set of the workout.
 */
export async function startRest(database: SQLiteDatabase, completedSetId: string) {
  await runInTransaction(database, () =>
    database.runAsync(
      `UPDATE workouts
       SET rest_exercise_id = exercises.id,
         rest_ends_at = ${addSeconds('$now', 'exercises.rest_seconds')}
       FROM workout_exercises AS exercises
       JOIN workout_sets ON workout_sets.workout_exercise_id = exercises.id
       WHERE workout_sets.id = $setId AND workouts.id = exercises.workout_id
         AND workouts.finished_at IS NULL AND exercises.rest_seconds IS NOT NULL
         AND EXISTS (
           SELECT 1 FROM workout_sets AS pending_sets
           JOIN workout_exercises ON workout_exercises.id = pending_sets.workout_exercise_id
           WHERE workout_exercises.workout_id = workouts.id AND pending_sets.completed_at IS NULL
         )`,
      { $setId: completedSetId, $now: new Date().toISOString() },
    ),
  );
}
