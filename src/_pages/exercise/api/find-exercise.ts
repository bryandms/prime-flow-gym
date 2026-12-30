import type { SQLiteDatabase } from 'expo-sqlite';

import type { WeightUnit } from '@/entities/exercise';

export type SavedSet = { id: string; reps: number; weight: number | null };

export type SavedExercise = {
  id: string;
  name: string;
  routineId: string;
  routineName: string;
  weightUnit: WeightUnit;
  sets: SavedSet[];
};

export async function findExercise(
  database: SQLiteDatabase,
  routineExerciseId: string,
): Promise<SavedExercise> {
  const exercise = await database.getFirstAsync<Omit<SavedExercise, 'id' | 'sets'>>(
    `SELECT exercises.name, routines.id AS routineId, routines.name AS routineName,
       weight_unit AS weightUnit
     FROM routine_exercises
     JOIN exercises ON exercises.id = routine_exercises.exercise_id
     JOIN routines ON routines.id = routine_exercises.routine_id
     WHERE routine_exercises.id = ? AND routine_exercises.deleted_at IS NULL`,
    [routineExerciseId],
  );
  if (!exercise) throw new Error('The exercise does not exist.');

  const sets = await database.getAllAsync<SavedSet>(
    `SELECT id, reps, weight
     FROM planned_sets
     WHERE routine_exercise_id = ? AND deleted_at IS NULL
     ORDER BY position`,
    [routineExerciseId],
  );
  return { ...exercise, id: routineExerciseId, sets };
}
