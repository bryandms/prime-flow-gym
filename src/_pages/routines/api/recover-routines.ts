import type { SQLiteDatabase } from 'expo-sqlite';

import { discardSupabaseClient, getSupabaseClient } from '@/shared/auth';
import { runInTransaction } from '@/shared/database';

const RECOVERY_TIME_LIMIT = 10_000;

export async function areRoutinesRecovered(database: SQLiteDatabase) {
  const recovery = await database.getFirstAsync('SELECT completed_at FROM recoveries');
  return recovery !== null;
}

export async function recoverRoutines(database: SQLiteDatabase) {
  const routines = await downloadWithTimeLimit();

  // Saved together: if the app closes before, the next launch downloads everything again.
  // Follows the rule of gym.push_routines, so changes made on the phone meanwhile are kept.
  // The server and the phone write dates differently, so they are not compared as text.
  await runInTransaction(database, async () => {
    await database.runAsync(
      `INSERT INTO routines (id, name, is_available, created_at, updated_at, deleted_at)
       SELECT value ->> 'id', value ->> 'name', value ->> 'is_available',
         value ->> 'created_at', value ->> 'updated_at', value ->> 'deleted_at'
       FROM json_each(?)
       WHERE true
       ON CONFLICT (id) DO UPDATE SET
         name = excluded.name,
         is_available = excluded.is_available,
         updated_at = excluded.updated_at,
         deleted_at = excluded.deleted_at
       WHERE routines.deleted_at IS NULL AND (
         excluded.deleted_at IS NOT NULL
         OR julianday(excluded.updated_at) > julianday(routines.updated_at)
       )`,
      [JSON.stringify(routines)],
    );
    await database.runAsync('INSERT INTO recoveries (completed_at) VALUES (?)', [
      new Date().toISOString(),
    ]);
  });
}

// Covers the session renewal too, which the library retries for about 30 seconds.
async function downloadWithTimeLimit() {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeLimit = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      // A retry would share the renewal that is still waiting.
      discardSupabaseClient();
      reject(new Error('The recovery took too long.'));
    }, RECOVERY_TIME_LIMIT);
  });
  try {
    return await Promise.race([downloadRoutines(), timeLimit]);
  } finally {
    clearTimeout(timer);
  }
}

async function downloadRoutines() {
  const { data: routines, error } = await getSupabaseClient()
    .schema('gym')
    .from('routines')
    .select('id, name, is_available, created_at, updated_at, deleted_at')
    // The library would retry for seconds before failing, and the screen already offers a retry.
    .retry(false);
  if (error) throw error;
  return routines;
}
