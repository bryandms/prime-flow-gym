import type { SQLiteDatabase } from 'expo-sqlite';

import type { ExerciseType } from '@/shared/exercise-type';

export type SavedExercise = { id: string; name: string; type: ExerciseType };

/** Also those that are in no routine. */
export function listSavedExercises(database: SQLiteDatabase) {
  return database.getAllAsync<SavedExercise>('SELECT id, name, type FROM exercises');
}
