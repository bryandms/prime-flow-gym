import type { SQLiteDatabase } from 'expo-sqlite';

export type SavedRoutine = { id: string; name: string };

export async function findRoutine(database: SQLiteDatabase, id: string) {
  const routine = await database.getFirstAsync<SavedRoutine>(
    'SELECT id, name FROM routines WHERE id = ?',
    [id],
  );
  if (!routine) throw new Error('The routine does not exist.');
  return routine;
}
