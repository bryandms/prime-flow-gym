import type { SQLiteDatabase } from 'expo-sqlite';

import { updateRestAlert } from '@/entities/workout';
import { runInTransaction } from '@/shared/database';

/** Deletes the row, because the one of a workout in progress was never uploaded. */
export async function resumeExercise(database: SQLiteDatabase, id: string) {
  const { changes } = await runInTransaction(database, () =>
    database.runAsync(
      `DELETE FROM workout_incidents
       WHERE workout_exercise_id = ? AND EXISTS (
         SELECT 1 FROM workout_exercises
         JOIN workouts ON workouts.id = workout_exercises.workout_id
         WHERE workout_exercises.id = workout_incidents.workout_exercise_id
           AND workouts.finished_at IS NULL
       )`,
      [id],
    ),
  );
  if (changes === 0) throw new Error('The exercise is not skipped in a workout in progress.');
  // With more pending sets, a rest can follow the one of the stopwatch.
  updateRestAlert(database);
}
