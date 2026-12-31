import type { SQLiteDatabase } from 'expo-sqlite';

import type { ExerciseType } from '@/shared/exercise-type';

export type SavedExercise = {
  id: string;
  name: string;
  type: ExerciseType;
  isInRoutine: boolean;
};

/** In alphabetical order, also those that are in no routine. */
export async function listSavedExercises(database: SQLiteDatabase, routineId: string) {
  const rows = await database.getAllAsync<
    Omit<SavedExercise, 'isInRoutine'> & { isInRoutine: number }
  >(
    `SELECT id, name, type, EXISTS (
       SELECT 1 FROM routine_exercises
       WHERE routine_exercises.exercise_id = exercises.id
         AND routine_exercises.routine_id = ?
         AND routine_exercises.deleted_at IS NULL
     ) AS isInRoutine
     FROM exercises
     ORDER BY created_at, id`,
    [routineId],
  );
  const exercises = rows.map((row) => ({ ...row, isInRoutine: row.isInRoutine === 1 }));
  // SQLite would place the names that start with an accent last.
  return exercises.sort((first, second) => first.name.localeCompare(second.name, 'es'));
}
