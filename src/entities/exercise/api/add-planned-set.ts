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
  {
    id,
    routineExerciseId,
    position,
    reps,
    duration,
    isToFailure,
    weight,
    weightUnit,
    createdAt,
  }: PlannedSet,
) {
  return database.runAsync(
    `INSERT INTO planned_sets
       (id, routine_exercise_id, position, reps, duration_seconds, is_to_failure, weight,
        weight_unit, created_at, updated_at)
     VALUES
       ($id, $routineExerciseId, $position, $reps, $duration, $isToFailure, $weight,
        $weightUnit, $createdAt, $createdAt)`,
    {
      $id: id,
      $routineExerciseId: routineExerciseId,
      $position: position,
      $reps: reps,
      $duration: duration,
      $isToFailure: isToFailure ? 1 : 0,
      $weight: weight,
      $weightUnit: weightUnit,
      $createdAt: createdAt,
    },
  );
}
