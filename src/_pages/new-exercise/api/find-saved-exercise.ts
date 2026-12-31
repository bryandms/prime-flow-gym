import type { SQLiteDatabase } from 'expo-sqlite';

import type { SavedExercise } from './list-saved-exercises';

export async function findSavedExercise(database: SQLiteDatabase, id: string) {
  const exercise = await database.getFirstAsync<Pick<SavedExercise, 'name' | 'type'>>(
    'SELECT name, type FROM exercises WHERE id = ?',
    [id],
  );
  if (!exercise) throw new Error(`There is no exercise ${id}.`);
  return exercise;
}
