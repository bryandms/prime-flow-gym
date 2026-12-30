import type { SQLiteDatabase } from 'expo-sqlite';

import { saveRoutineChange } from '@/entities/routine';

import type { SavedRoutine } from './find-routine';
import { NEXT_UPDATE_DATE } from './next-update-date';

export async function saveChanges(database: SQLiteDatabase, { id, name }: SavedRoutine) {
  await saveRoutineChange(database, {
    id,
    write: () =>
      database.runAsync(
        `UPDATE routines
         SET name = $name, updated_at = ${NEXT_UPDATE_DATE}
         WHERE id = $id AND name <> $name`,
        { $id: id, $name: name, $now: new Date().toISOString() },
      ),
  });
}
