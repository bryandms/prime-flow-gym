import type { SQLiteDatabase } from 'expo-sqlite';

import { addSeconds, runInTransaction } from '@/shared/database';

/** Starts the rest of the exercise of that set, which was just completed. */
export async function startRest(database: SQLiteDatabase, completedSetId: string) {
  await runInTransaction(database, () =>
    database.runAsync(
      `UPDATE workouts
       SET rest_exercise_id = exercises.id,
         rest_ends_at = ${addSeconds('$now', 'exercises.rest_seconds')}
       FROM workout_exercises AS exercises
       JOIN workout_sets ON workout_sets.workout_exercise_id = exercises.id
       WHERE workout_sets.id = $setId AND workouts.id = exercises.workout_id
         AND workouts.finished_at IS NULL AND exercises.rest_seconds IS NOT NULL`,
      { $setId: completedSetId, $now: new Date().toISOString() },
    ),
  );
}
