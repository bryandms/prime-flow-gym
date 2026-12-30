import type { SQLiteDatabase } from 'expo-sqlite';

export async function findRoutine(database: SQLiteDatabase, id: string) {
  const routine = await database.getFirstAsync<{ name: string; isDeleted: number }>(
    'SELECT name, deleted_at IS NOT NULL AS isDeleted FROM routines WHERE id = ?',
    [id],
  );
  return routine && { name: routine.name, isDeleted: routine.isDeleted === 1 };
}
