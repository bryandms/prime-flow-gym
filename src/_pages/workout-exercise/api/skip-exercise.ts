import type { SQLiteDatabase } from 'expo-sqlite';

import { updateRestAlert, type Incident } from '@/entities/workout';
import { endRestWithoutPendingSets } from '@/features/rest-timer';
import { runInTransaction } from '@/shared/database';

type SkippedExercise = Incident & { id: string };

/**
 * Only in a workout in progress. Its sets stay as they are, but they are not pending any more, so
 * without others the rest ends too.
 */
export async function skipExercise(
  database: SQLiteDatabase,
  { id, reason, notes }: SkippedExercise,
) {
  await runInTransaction(database, async () => {
    const { changes } = await database.runAsync(
      `INSERT INTO workout_incidents
         (id, workout_exercise_id, reason, notes, created_at, updated_at)
       SELECT workout_exercises.id, workout_exercises.id, $reason, $notes, $now, $now
       FROM workout_exercises
       JOIN workouts ON workouts.id = workout_exercises.workout_id
       WHERE workout_exercises.id = $id AND workouts.finished_at IS NULL`,
      { $id: id, $reason: reason, $notes: notes, $now: new Date().toISOString() },
    );
    if (changes === 0) throw new Error('The exercise is not in a workout in progress.');
    await endRestWithoutPendingSets(database, id);
  });
  updateRestAlert(database);
}
