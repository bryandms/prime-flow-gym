import type { SQLiteDatabase } from 'expo-sqlite';

import { updateRestAlert } from '@/entities/workout';
import { endRestWithoutPendingSets } from '@/features/rest-timer';
import { runInTransaction } from '@/shared/database';

/**
 * Deletes the row, because it was never uploaded, and moves the next sets up. Only an extra set that
 * is not done, in a workout in progress. Without other pending sets, the rest ends too.
 */
export async function removeSet(database: SQLiteDatabase, id: string) {
  await runInTransaction(database, async () => {
    const removedSet = await database.getFirstAsync<{ exerciseId: string; position: number }>(
      `DELETE FROM workout_sets
       WHERE id = ? AND is_extra = 1 AND completed_at IS NULL AND EXISTS (
         SELECT 1 FROM workout_exercises
         JOIN workouts ON workouts.id = workout_exercises.workout_id
         WHERE workout_exercises.id = workout_sets.workout_exercise_id
           AND workouts.finished_at IS NULL
       )
       RETURNING workout_exercise_id AS exerciseId, position`,
      [id],
    );
    if (!removedSet) throw new Error('The set cannot be removed.');

    await database.runAsync(
      `UPDATE workout_sets
       SET position = position - 1, updated_at = $now
       WHERE workout_exercise_id = $exerciseId AND position > $position`,
      {
        $exerciseId: removedSet.exerciseId,
        $position: removedSet.position,
        $now: new Date().toISOString(),
      },
    );
    await endRestWithoutPendingSets(database, removedSet.exerciseId);
  });
  updateRestAlert(database);
}
