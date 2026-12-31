import type { SQLiteDatabase } from 'expo-sqlite';

import { NEXT_UPDATE_DATE } from '@/shared/database';
import { saveWithBackup } from '@/shared/sync';

/** Keeps the row marked as deleted: the backup needs it, and a recovery cannot bring it back. */
export async function deleteWorkout(database: SQLiteDatabase, id: string) {
  await saveWithBackup(database, async () => {
    const { changes } = await database.runAsync(
      `UPDATE workouts
       SET deleted_at = $now, updated_at = ${NEXT_UPDATE_DATE}
       WHERE id = $id AND deleted_at IS NULL`,
      { $id: id, $now: new Date().toISOString() },
    );
    return changes === 0 ? [] : [{ table: 'workouts', id }];
  });
}
