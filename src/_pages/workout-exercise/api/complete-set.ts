import type { SQLiteDatabase } from 'expo-sqlite';

import { runInTransaction } from '@/shared/database';

type CompletedSet = { id: string; reps: number; weight: number | null };

export async function completeSet(database: SQLiteDatabase, { id, reps, weight }: CompletedSet) {
  await runInTransaction(database, () =>
    database.runAsync(
      `UPDATE workout_sets
       SET reps = $reps, weight = $weight, completed_at = $now, updated_at = $now
       WHERE id = $id`,
      { $id: id, $reps: reps, $weight: weight, $now: new Date().toISOString() },
    ),
  );
}
