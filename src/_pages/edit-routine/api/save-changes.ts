import type { SQLiteDatabase } from 'expo-sqlite';

import { saveRoutineChange } from '@/entities/routine';
import { NEXT_UPDATE_DATE } from '@/shared/database';

import type { SavedRoutine } from './find-routine';

export async function saveChanges(
  database: SQLiteDatabase,
  { id, name, isAvailable }: SavedRoutine,
) {
  await saveRoutineChange(database, {
    id,
    write: () =>
      database.runAsync(
        `UPDATE routines
         SET name = $name, is_available = $isAvailable, updated_at = ${NEXT_UPDATE_DATE}
         WHERE id = $id AND deleted_at IS NULL AND (name, is_available) <> ($name, $isAvailable)`,
        { $id: id, $name: name, $isAvailable: isAvailable ? 1 : 0, $now: new Date().toISOString() },
      ),
  });
}
