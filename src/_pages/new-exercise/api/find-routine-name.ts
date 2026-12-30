import type { SQLiteDatabase } from 'expo-sqlite';

export async function findRoutineName(database: SQLiteDatabase, routineId: string) {
  const routine = await database.getFirstAsync<{ name: string }>(
    'SELECT name FROM routines WHERE id = ? AND deleted_at IS NULL',
    [routineId],
  );
  return routine?.name;
}
