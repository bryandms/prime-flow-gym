import type { SQLiteDatabase } from 'expo-sqlite';

import { addSeconds } from '@/shared/database';

import { PENDING_SETS } from './pending-sets';

type CompletedSet = { workoutId: string; setId: string; completedAt: string };

/**
 * For a transaction. Replaces the rest with the one of the exercise of that set, which was just
 * completed. There is none without rest time or after the last pending set of the workout. Returns
 * whether it started.
 */
export async function replaceRest(
  database: SQLiteDatabase,
  { workoutId, setId, completedAt }: CompletedSet,
) {
  await clearRest(database, workoutId);
  const { changes } = await database.runAsync(
    `UPDATE workouts
     SET rest_exercise_id = exercises.id,
       rest_ends_at = ${addSeconds('$completedAt', 'exercises.rest_seconds')}
     FROM workout_exercises AS exercises
     JOIN workout_sets ON workout_sets.workout_exercise_id = exercises.id
     WHERE workouts.id = $workoutId AND workouts.finished_at IS NULL
       AND workout_sets.id = $setId AND exercises.rest_seconds IS NOT NULL
       AND EXISTS (${PENDING_SETS})`,
    { $workoutId: workoutId, $setId: setId, $completedAt: completedAt },
  );
  return changes > 0;
}

/** For a transaction. */
export function clearRest(database: SQLiteDatabase, workoutId: string) {
  return database.runAsync(
    `UPDATE workouts
     SET rest_exercise_id = NULL, rest_ends_at = NULL
     WHERE id = ? AND rest_ends_at IS NOT NULL`,
    [workoutId],
  );
}
