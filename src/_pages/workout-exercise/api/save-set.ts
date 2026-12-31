import type { SQLiteDatabase } from 'expo-sqlite';

import { runInTransaction } from '@/shared/database';

type LoggedSet = { id: string; reps: number; weight: number | null };

/**
 * Completes the set, or corrects it if it already was. Only in a workout in progress: a finished one
 * is already backed up, and would not be again.
 */
export async function saveSet(database: SQLiteDatabase, { id, reps, weight }: LoggedSet) {
  const { changes } = await runInTransaction(database, () =>
    database.runAsync(
      `UPDATE workout_sets
       SET reps = $reps, weight = $weight, completed_at = coalesce(completed_at, $now),
         updated_at = $now
       WHERE id = $id AND EXISTS (
         SELECT 1 FROM workout_exercises
         JOIN workouts ON workouts.id = workout_exercises.workout_id
         WHERE workout_exercises.id = workout_sets.workout_exercise_id
           AND workouts.finished_at IS NULL
       )`,
      { $id: id, $reps: reps, $weight: weight, $now: new Date().toISOString() },
    ),
  );
  if (changes === 0) throw new Error('The set is not in a workout in progress.');
}
