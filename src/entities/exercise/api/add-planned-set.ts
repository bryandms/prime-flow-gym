import type { SQLiteDatabase } from 'expo-sqlite';

import type { SetValues } from '../model/sets-schema';

type PlannedSet = Omit<SetValues, 'savedId'> & {
  id: string;
  routineExerciseId: string;
  position: number;
  createdAt: string;
};

export function addPlannedSet(
  database: SQLiteDatabase,
  { id, routineExerciseId, position, reps, duration, weight, weightUnit, createdAt }: PlannedSet,
) {
  return database.runAsync(
    `INSERT INTO planned_sets
       (id, routine_exercise_id, position, reps, duration_seconds, weight, weight_unit,
        created_at, updated_at)
     VALUES
       ($id, $routineExerciseId, $position, $reps, $duration, $weight, $weightUnit,
        $createdAt, $createdAt)`,
    {
      $id: id,
      $routineExerciseId: routineExerciseId,
      $position: position,
      $reps: reps,
      $duration: duration,
      $weight: weight,
      $weightUnit: weightUnit,
      $createdAt: createdAt,
    },
  );
}
