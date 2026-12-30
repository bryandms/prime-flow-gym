import type { SQLiteDatabase } from 'expo-sqlite';

import { runInTransaction } from '@/shared/database';

export async function finishWorkout(database: SQLiteDatabase, id: string) {
  const now = new Date().toISOString();
  await runInTransaction(database, () =>
    database.runAsync(
      `UPDATE workouts
       SET finished_at = $now, updated_at = $now
       WHERE id = $id AND finished_at IS NULL`,
      { $id: id, $now: now },
    ),
  );
}
