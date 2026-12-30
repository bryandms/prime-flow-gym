import type { SQLiteDatabase } from 'expo-sqlite';

export type SavedRoutine = { id: string; name: string; isAvailable: boolean };

type RoutineRow = { name: string; is_available: number; deleted_at: string | null };

/** Returns null if the routine was deleted. */
export async function findRoutine(
  database: SQLiteDatabase,
  id: string,
): Promise<SavedRoutine | null> {
  const routine = await database.getFirstAsync<RoutineRow>(
    'SELECT name, is_available, deleted_at FROM routines WHERE id = ?',
    [id],
  );
  if (!routine) throw new Error('The routine does not exist.');
  if (routine.deleted_at !== null) return null;
  return { id, name: routine.name, isAvailable: routine.is_available === 1 };
}
