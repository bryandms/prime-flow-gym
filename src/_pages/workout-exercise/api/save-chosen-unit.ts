import type { SQLiteDatabase } from 'expo-sqlite';

import { runInTransaction } from '@/shared/database';
import type { WeightUnit } from '@/shared/weight';

type UnitChoice = { workoutExerciseId: string; unit: WeightUnit };

/** For the pending sets of the exercise, only in a workout in progress. */
export async function saveChosenUnit(
  database: SQLiteDatabase,
  { workoutExerciseId, unit }: UnitChoice,
) {
  const { changes } = await runInTransaction(database, () =>
    database.runAsync(
      `UPDATE workout_exercises
       SET chosen_unit = $unit
       WHERE id = $workoutExerciseId AND EXISTS (
         SELECT 1 FROM workouts
         WHERE workouts.id = workout_exercises.workout_id AND workouts.finished_at IS NULL
       )`,
      { $workoutExerciseId: workoutExerciseId, $unit: unit },
    ),
  );
  if (changes === 0) throw new Error('The exercise is not in a workout in progress.');
}
