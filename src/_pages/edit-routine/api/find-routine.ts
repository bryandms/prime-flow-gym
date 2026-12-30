import type { SQLiteDatabase } from 'expo-sqlite';

export type SavedRoutine = { id: string; name: string; isAvailable: boolean };

export async function findRoutine(database: SQLiteDatabase, id: string): Promise<SavedRoutine> {
  const routine = await database.getFirstAsync<{ name: string; is_available: number }>(
    'SELECT name, is_available FROM routines WHERE id = ? AND deleted_at IS NULL',
    [id],
  );
  if (!routine) throw new Error('The routine does not exist.');
  return { id, name: routine.name, isAvailable: routine.is_available === 1 };
}
