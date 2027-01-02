import { randomUUID } from 'expo-crypto';
import type { SQLiteDatabase } from 'expo-sqlite';

import { updateRestAlert } from '@/entities/workout';
import { runInTransaction } from '@/shared/database';

/**
 * Adds a set after the last one, planned with what was done in it, or with its plan if it is
 * pending. After one to failure, it is to failure too, with that weight. Returns its id.
 */
export async function addSet(database: SQLiteDatabase, workoutExerciseId: string) {
  const id = randomUUID();
  const { changes } = await runInTransaction(database, () =>
    database.runAsync(
      `INSERT INTO workout_sets
         (id, workout_exercise_id, position, planned_reps, planned_duration_seconds, is_to_failure,
          planned_weight, planned_weight_unit, weight_unit, is_extra, created_at, updated_at)
       SELECT $id, last_set.workout_exercise_id, last_set.position + 1,
         iif(last_set.completed_at IS NULL OR last_set.is_to_failure = 1, last_set.planned_reps,
           last_set.reps),
         iif(last_set.completed_at IS NULL OR last_set.is_to_failure = 1,
           last_set.planned_duration_seconds, last_set.duration_seconds),
         last_set.is_to_failure,
         iif(last_set.completed_at IS NULL, last_set.planned_weight, last_set.weight),
         last_set.weight_unit, last_set.weight_unit, 1, $now, $now
       FROM workout_sets AS last_set
       JOIN workout_exercises ON workout_exercises.id = last_set.workout_exercise_id
       JOIN workouts ON workouts.id = workout_exercises.workout_id
       WHERE workout_exercises.id = $workoutExerciseId AND workouts.finished_at IS NULL
       ORDER BY last_set.position DESC
       LIMIT 1`,
      { $id: id, $workoutExerciseId: workoutExerciseId, $now: new Date().toISOString() },
    ),
  );
  if (changes === 0) throw new Error('The exercise is not in a workout in progress.');
  // With another pending set, a rest can follow the one of the stopwatch.
  updateRestAlert(database);
  return id;
}
