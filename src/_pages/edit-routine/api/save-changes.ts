import type { SQLiteDatabase } from 'expo-sqlite';

import type { SavedRoutine } from './find-routine';

export async function saveChanges(database: SQLiteDatabase, { id, name }: SavedRoutine) {
  await database.runAsync('UPDATE routines SET name = ?, updated_at = ? WHERE id = ?', [
    name,
    new Date().toISOString(),
    id,
  ]);
}
