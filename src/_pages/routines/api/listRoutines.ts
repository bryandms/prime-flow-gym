import type { SQLiteDatabase } from 'expo-sqlite';

export type Routine = { id: string; name: string };

export function listRoutines(database: SQLiteDatabase) {
  return database.getAllAsync<Routine>('SELECT id, name FROM routines ORDER BY created_at DESC');
}
