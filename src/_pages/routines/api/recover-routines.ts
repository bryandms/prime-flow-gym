import type { SQLiteDatabase } from 'expo-sqlite';

import { getSupabaseClient } from '@/shared/auth';

export async function areRoutinesRecovered(database: SQLiteDatabase) {
  const recovery = await database.getFirstAsync('SELECT completed_at FROM recoveries');
  return recovery !== null;
}

export async function recoverRoutines(database: SQLiteDatabase) {
  const { data: routines, error } = await getSupabaseClient()
    .schema('gym')
    .from('routines')
    .select('id, name, created_at, updated_at')
    // The library would retry for seconds before failing, and the screen already offers a retry.
    .retry(false);
  if (error) throw error;

  // A single statement, so either every routine is saved or none is.
  await database.runAsync(
    `INSERT INTO routines (id, name, created_at, updated_at, is_backed_up)
     SELECT value ->> 'id', value ->> 'name', value ->> 'created_at', value ->> 'updated_at', 1
     FROM json_each(?)
     WHERE true
     ON CONFLICT (id) DO NOTHING`,
    [JSON.stringify(routines)],
  );
  // Saved last: if the app closes before, the next launch downloads again without duplicating.
  await database.runAsync('INSERT INTO recoveries (completed_at) VALUES (?)', [
    new Date().toISOString(),
  ]);
}
