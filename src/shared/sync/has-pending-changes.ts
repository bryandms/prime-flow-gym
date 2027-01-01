import type { SQLiteDatabase } from 'expo-sqlite';

/** Whether the phone has changes that are not uploaded yet. */
export async function hasPendingChanges(database: SQLiteDatabase) {
  const entry = await database.getFirstAsync('SELECT 1 FROM outbox LIMIT 1');
  return entry !== null;
}
