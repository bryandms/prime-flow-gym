import type { SQLiteDatabase } from 'expo-sqlite';

type PlannedSet = {
  id: string;
  routineExerciseId: string;
  position: number;
  reps: number;
  weight: number | null;
  createdAt: string;
};

export function addPlannedSet(
  database: SQLiteDatabase,
  { id, routineExerciseId, position, reps, weight, createdAt }: PlannedSet,
) {
  return database.runAsync(
    `INSERT INTO planned_sets
       (id, routine_exercise_id, position, reps, weight, created_at, updated_at)
     VALUES ($id, $routineExerciseId, $position, $reps, $weight, $createdAt, $createdAt)`,
    {
      $id: id,
      $routineExerciseId: routineExerciseId,
      $position: position,
      $reps: reps,
      $weight: weight,
      $createdAt: createdAt,
    },
  );
}
