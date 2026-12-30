import type { SQLiteDatabase } from 'expo-sqlite';

import { NEXT_UPDATE_DATE } from '@/shared/database';
import { saveWithBackup } from '@/shared/sync';

/**
 * Removes only its place in the routine. The row stays marked as deleted: the backup needs it, and
 * a recovery cannot bring it back.
 */
export async function removeExercise(database: SQLiteDatabase, routineExerciseId: string) {
  await saveWithBackup(database, async () => {
    const { changes } = await database.runAsync(
      `UPDATE routine_exercises
       SET deleted_at = $now, updated_at = ${NEXT_UPDATE_DATE}
       WHERE id = $id AND deleted_at IS NULL`,
      { $id: routineExerciseId, $now: new Date().toISOString() },
    );
    return changes === 0 ? [] : [{ table: 'routine_exercises', id: routineExerciseId }];
  });
}
