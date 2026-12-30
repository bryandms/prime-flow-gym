import type { SQLiteDatabase } from 'expo-sqlite';

import { saveRoutineChange } from '@/entities/routine';

import { NEXT_UPDATE_DATE } from './next-update-date';

/** Keeps the row marked as deleted: the backup needs it, and a recovery cannot bring it back. */
export async function deleteRoutine(database: SQLiteDatabase, id: string) {
  await saveRoutineChange(database, {
    id,
    write: () =>
      database.runAsync(
        `UPDATE routines
         SET deleted_at = $now, updated_at = ${NEXT_UPDATE_DATE}
         WHERE id = $id AND deleted_at IS NULL`,
        { $id: id, $now: new Date().toISOString() },
      ),
  });
}
