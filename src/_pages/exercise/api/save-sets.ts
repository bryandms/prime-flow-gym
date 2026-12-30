import type { SQLiteDatabase } from 'expo-sqlite';

import type { SetsValues } from '@/entities/exercise';
import { NEXT_UPDATE_DATE } from '@/shared/database';
import { saveWithBackup } from '@/shared/sync';

export async function saveSets(database: SQLiteDatabase, { sets }: SetsValues) {
  const now = new Date().toISOString();

  await saveWithBackup(database, async () => {
    for (const { savedId, reps, weight } of sets) {
      if (savedId === undefined) continue;
      await database.runAsync(
        `UPDATE planned_sets
         SET reps = $reps, weight = $weight, updated_at = ${NEXT_UPDATE_DATE}
         WHERE id = $id`,
        { $id: savedId, $reps: reps, $weight: weight, $now: now },
      );
    }
    return [];
  });
}
