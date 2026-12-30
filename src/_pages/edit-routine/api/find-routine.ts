import type { SQLiteDatabase } from 'expo-sqlite';

export type SavedRoutine = { id: string; name: string };

export function findRoutine(database: SQLiteDatabase, id: string) {
  return database.getFirstAsync<SavedRoutine>('SELECT id, name FROM routines WHERE id = ?', [id]);
}
