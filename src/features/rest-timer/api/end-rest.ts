import type { SQLiteDatabase } from 'expo-sqlite';

import { runInTransaction } from '@/shared/database';

export async function endRest(database: SQLiteDatabase, workoutId: string) {
  await runInTransaction(database, () => clearRest(database, workoutId));
}

/** For a transaction that also does something else. */
export function clearRest(database: SQLiteDatabase, workoutId: string) {
  return database.runAsync(
    `UPDATE workouts
     SET rest_exercise_id = NULL, rest_ends_at = NULL
     WHERE id = ? AND rest_ends_at IS NOT NULL`,
    [workoutId],
  );
}
