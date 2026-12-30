import type { SQLiteDatabase } from 'expo-sqlite';

import { findWorkout } from './find-workout';

export async function findWorkoutInProgress(database: SQLiteDatabase) {
  const row = await database.getFirstAsync<{ id: string }>(
    'SELECT id FROM workouts WHERE finished_at IS NULL',
  );
  return row && findWorkout(database, row.id);
}
