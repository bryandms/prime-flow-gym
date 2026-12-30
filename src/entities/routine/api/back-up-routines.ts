import type { SQLiteDatabase } from 'expo-sqlite';

import { getSupabaseClient } from '@/shared/auth';

type RoutineRow = { id: string; name: string; created_at: string; updated_at: string };

type Backup = { isRunning: boolean; isRequested: boolean };

const backups = new WeakMap<SQLiteDatabase, Backup>();

/** Only one backup runs at a time. A request made meanwhile repeats it when it ends. */
export async function backUpRoutines(database: SQLiteDatabase) {
  const backup = getBackup(database);
  backup.isRequested = true;
  if (backup.isRunning) return;

  backup.isRunning = true;
  while (backup.isRequested) {
    backup.isRequested = false;
    await backUpPendingRoutines(database);
  }
  backup.isRunning = false;
}

function getBackup(database: SQLiteDatabase) {
  const backup = backups.get(database) ?? { isRunning: false, isRequested: false };
  backups.set(database, backup);
  return backup;
}

async function backUpPendingRoutines(database: SQLiteDatabase) {
  try {
    const routines = await listPendingRoutines(database);
    if (routines.length === 0) return;

    await uploadRoutines(routines);
    await markAsBackedUp(database, routines);
  } catch {
    // The routines stay pending, so the next backup includes them.
  }
}

function listPendingRoutines(database: SQLiteDatabase) {
  return database.getAllAsync<RoutineRow>(
    'SELECT id, name, created_at, updated_at FROM routines WHERE is_backed_up = 0',
  );
}

async function uploadRoutines(routines: RoutineRow[]) {
  const { error } = await getSupabaseClient()
    .schema('gym')
    .from('routines')
    .upsert(routines, { ignoreDuplicates: true });
  if (error) throw error;
}

async function markAsBackedUp(database: SQLiteDatabase, routines: RoutineRow[]) {
  const ids = JSON.stringify(routines.map((routine) => routine.id));
  await database.runAsync(
    'UPDATE routines SET is_backed_up = 1 WHERE id IN (SELECT value FROM json_each(?))',
    [ids],
  );
}
