import type { SQLiteDatabase } from 'expo-sqlite';

import type { WeightUnit } from '@/shared/weight';

export type LastResult = {
  /** The set of the open workout with the same position. */
  setId: string;
  reps: number;
  weight: number | null;
  weightUnit: WeightUnit;
};

/** What was done in each set, in the last finished workout with at least one set of the exercise. */
export function listLastResults(database: SQLiteDatabase, workoutExerciseId: string) {
  return database.getAllAsync<LastResult>(
    `SELECT open_sets.id AS setId, last_sets.reps, last_sets.weight,
       last_sets.weight_unit AS weightUnit
     FROM workout_sets AS open_sets
     JOIN workout_sets AS last_sets ON last_sets.position = open_sets.position
     WHERE open_sets.workout_exercise_id = $workoutExerciseId
       AND last_sets.completed_at IS NOT NULL
       AND last_sets.workout_exercise_id = (
         SELECT past_exercises.id
         FROM workout_exercises AS open_exercise
         JOIN workout_exercises AS past_exercises
           ON past_exercises.exercise_id = open_exercise.exercise_id
         JOIN workouts ON workouts.id = past_exercises.workout_id
         WHERE open_exercise.id = $workoutExerciseId
           AND workouts.id <> open_exercise.workout_id
           AND workouts.finished_at IS NOT NULL AND workouts.deleted_at IS NULL
           AND EXISTS (
             SELECT 1 FROM workout_sets
             WHERE workout_sets.workout_exercise_id = past_exercises.id
               AND workout_sets.completed_at IS NOT NULL
           )
         ORDER BY julianday(workouts.finished_at) DESC, workouts.id DESC, past_exercises.position
         LIMIT 1
       )`,
    { $workoutExerciseId: workoutExerciseId },
  );
}
