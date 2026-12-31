import type { SQLiteDatabase } from 'expo-sqlite';

import { addSeconds, runInTransaction } from '@/shared/database';

import { clearRest } from './end-rest';

type CompletedSet = { workoutId: string; setId: string };

/**
 * Replaces the rest with the one of the exercise of that set, which was just completed. There is
 * none without rest time or after the last pending set of the workout.
 */
export async function startRest(database: SQLiteDatabase, { workoutId, setId }: CompletedSet) {
  const now = new Date().toISOString();

  await runInTransaction(database, async () => {
    await clearRest(database, workoutId);
    await database.runAsync(
      `UPDATE workouts
       SET rest_exercise_id = exercises.id,
         rest_ends_at = ${addSeconds('$now', 'exercises.rest_seconds')}
       FROM workout_exercises AS exercises
       JOIN workout_sets ON workout_sets.workout_exercise_id = exercises.id
       WHERE workouts.id = $workoutId AND workouts.finished_at IS NULL
         AND workout_sets.id = $setId AND exercises.rest_seconds IS NOT NULL
         AND EXISTS (
           SELECT 1 FROM workout_sets AS pending_sets
           JOIN workout_exercises ON workout_exercises.id = pending_sets.workout_exercise_id
           WHERE workout_exercises.workout_id = $workoutId AND pending_sets.completed_at IS NULL
         )`,
      { $workoutId: workoutId, $setId: setId, $now: now },
    );
  });
}
