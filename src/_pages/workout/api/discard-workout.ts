import type { SQLiteDatabase } from 'expo-sqlite';

import { updateRestAlert } from '@/entities/workout';
import { runInTransaction } from '@/shared/database';

/** Deletes the rows, because those of a workout in progress were never uploaded. */
export async function discardWorkout(database: SQLiteDatabase, id: string) {
  await runInTransaction(database, async () => {
    for (const table of ['workout_incidents', 'workout_sets']) {
      await database.runAsync(
        `DELETE FROM ${table} WHERE workout_exercise_id IN (
           SELECT id FROM workout_exercises WHERE workout_id = ?
         )`,
        [id],
      );
    }
    await database.runAsync('DELETE FROM workout_exercises WHERE workout_id = ?', [id]);
    const { changes } = await database.runAsync(
      'DELETE FROM workouts WHERE id = ? AND finished_at IS NULL',
      [id],
    );
    // Undoes the previous deletions too.
    if (changes === 0) throw new Error('The workout is not in progress.');
  });
  updateRestAlert(database);
}
