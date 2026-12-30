import type { SQLiteDatabase } from 'expo-sqlite';

export async function countUnavailableRoutines(database: SQLiteDatabase) {
  const row = await database.getFirstAsync<{ count: number }>(
    'SELECT count(*) AS count FROM routines WHERE deleted_at IS NULL AND is_available = 0',
  );
  return row?.count ?? 0;
}
