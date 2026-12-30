import type { SQLiteDatabase } from 'expo-sqlite';

import { getSupabaseClient } from '@/shared/auth';
import { runInTransaction } from '@/shared/database';

import { getBackup, recordBackupResult } from '../model/backup';

type PendingRoutine = {
  id: string;
  name: string;
  is_available: number;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  lastEntryId: number;
};

/** Only one backup runs at a time. A request made meanwhile repeats it when it ends. */
export async function backUpRoutines(database: SQLiteDatabase) {
  const backup = getBackup(database);
  backup.isRequested = true;
  if (backup.isRunning) return;

  backup.isRunning = true;
  while (backup.isRequested) {
    backup.isRequested = false;
    const hasSucceeded = await backUpPendingRoutines(database);
    recordBackupResult(backup, !hasSucceeded);
  }
  backup.isRunning = false;
}

async function backUpPendingRoutines(database: SQLiteDatabase) {
  try {
    const routines = await listPendingRoutines(database);
    const lastEntryId = routines.at(-1)?.lastEntryId;
    if (lastEntryId === undefined) return true;

    await uploadRoutines(routines);
    await removeEntriesUntil(database, lastEntryId);
    return true;
  } catch {
    // The entries stay in the outbox, so the next backup includes them.
    return false;
  }
}

// In a transaction of its own, so it never reads a change that is still being saved.
function listPendingRoutines(database: SQLiteDatabase) {
  return runInTransaction(database, () =>
    database.getAllAsync<PendingRoutine>(
      `SELECT routines.id, name, is_available, created_at, updated_at, deleted_at,
         max(outbox.id) AS lastEntryId
       FROM outbox
       JOIN routines ON routines.id = outbox.routine_id
       GROUP BY routines.id
       ORDER BY lastEntryId`,
    ),
  );
}

async function uploadRoutines(routines: PendingRoutine[]) {
  const changes = routines.map(({ lastEntryId, ...routine }) => ({
    ...routine,
    is_available: routine.is_available === 1,
  }));
  const { error } = await getSupabaseClient().schema('gym').rpc('push_routines', { changes });
  if (error) throw error;
}

// Changes made during the upload have later entries, so they stay pending.
async function removeEntriesUntil(database: SQLiteDatabase, lastEntryId: number) {
  await runInTransaction(database, () =>
    database.runAsync('DELETE FROM outbox WHERE id <= ?', [lastEntryId]),
  );
}
