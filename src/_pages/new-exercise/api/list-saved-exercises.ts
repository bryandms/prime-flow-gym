import type { SQLiteDatabase } from 'expo-sqlite';

import type { ExerciseType } from '@/shared/exercise-type';

export type SavedExercise = { id: string; name: string; type: ExerciseType };

/** In alphabetical order, also those that are in no routine. */
export async function listSavedExercises(database: SQLiteDatabase) {
  const exercises = await database.getAllAsync<SavedExercise>(
    'SELECT id, name, type FROM exercises ORDER BY created_at, id',
  );
  // SQLite would place the names that start with an accent last.
  return exercises.sort((first, second) => first.name.localeCompare(second.name, 'es'));
}
