import type { SQLiteDatabase } from 'expo-sqlite';

import type { WeightUnit } from '../model/weight-unit';

type PlannedSet = {
  id: string;
  routineExerciseId: string;
  position: number;
  reps: number;
  weight: number | null;
  weightUnit: WeightUnit;
  createdAt: string;
};

export function addPlannedSet(
  database: SQLiteDatabase,
  { id, routineExerciseId, position, reps, weight, weightUnit, createdAt }: PlannedSet,
) {
  return database.runAsync(
    `INSERT INTO planned_sets
       (id, routine_exercise_id, position, reps, weight, weight_unit, created_at, updated_at)
     VALUES
       ($id, $routineExerciseId, $position, $reps, $weight, $weightUnit, $createdAt, $createdAt)`,
    {
      $id: id,
      $routineExerciseId: routineExerciseId,
      $position: position,
      $reps: reps,
      $weight: weight,
      $weightUnit: weightUnit,
      $createdAt: createdAt,
    },
  );
}
