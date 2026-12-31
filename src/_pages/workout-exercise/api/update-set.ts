import type { SQLiteDatabase } from 'expo-sqlite';

import { updateRestAlert, type WorkoutSet } from '@/entities/workout';
import { runInTransaction } from '@/shared/database';

type LoggedSet = Pick<WorkoutSet, 'id' | 'reps' | 'duration' | 'weight'>;

/** Completes the set, or corrects it if it already was, without changing when it was done. */
export function saveSet(database: SQLiteDatabase, { id, reps, duration, weight }: LoggedSet) {
  return updateSet(database, {
    id,
    values: `reps = $reps, duration_seconds = $duration, weight = $weight,
      completed_at = coalesce(completed_at, $now)`,
    parameters: { $reps: reps, $duration: duration, $weight: weight },
  });
}

export function markSetAsNotDone(database: SQLiteDatabase, id: string) {
  return updateSet(database, {
    id,
    values: 'reps = NULL, duration_seconds = NULL, weight = NULL, completed_at = NULL',
  });
}

type SetUpdate = { id: string; values: string; parameters?: Record<string, number | null> };

/** Only in a workout in progress: a finished one is already backed up, and would not be again. */
async function updateSet(database: SQLiteDatabase, { id, values, parameters }: SetUpdate) {
  const { changes } = await runInTransaction(database, () =>
    database.runAsync(
      `UPDATE workout_sets
       SET ${values}, updated_at = $now
       WHERE id = $id AND EXISTS (
         SELECT 1 FROM workout_exercises
         JOIN workouts ON workouts.id = workout_exercises.workout_id
         WHERE workout_exercises.id = workout_sets.workout_exercise_id
           AND workouts.finished_at IS NULL
       )`,
      { ...parameters, $id: id, $now: new Date().toISOString() },
    ),
  );
  if (changes === 0) throw new Error('The set is not in a workout in progress.');
  // Whether a rest follows the set of the stopwatch depends on the pending ones.
  updateRestAlert(database);
}
