import type { SQLiteDatabase } from 'expo-sqlite';

import { runInTransaction } from '@/shared/database';

export async function endRest(database: SQLiteDatabase, workoutId: string) {
  await runInTransaction(database, () =>
    database.runAsync(
      `UPDATE workouts
       SET rest_exercise_id = NULL, rest_ends_at = NULL
       WHERE id = ? AND rest_ends_at IS NOT NULL`,
      [workoutId],
    ),
  );
}
