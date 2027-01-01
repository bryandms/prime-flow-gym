import type { SQLiteDatabase } from 'expo-sqlite';

import { updateRestAlert } from '@/entities/workout';
import { endSession } from '@/shared/auth';
import { runInTransaction } from '@/shared/database';
import {
  backUpChanges,
  deleteSyncedData,
  hasPendingChanges,
  interruptTransfers,
} from '@/shared/sync';

type SignOutOptions = { losesPendingChanges: boolean };

/**
 * Deletes the data of the phone and ends its session, or returns what prevents it and changes nothing.
 * The session ends last: if the app closes before, the user is still signed in and recovers the data.
 */
export async function signOut(
  database: SQLiteDatabase,
  { losesPendingChanges }: SignOutOptions,
): Promise<'pendingChanges' | null> {
  if (!losesPendingChanges && (await hasPendingChanges(database))) await backUpChanges(database);

  // A download that ends later would bring the data back.
  return interruptTransfers(database, async () => {
    const hasDeletedData = await runInTransaction(database, async () => {
      if (!losesPendingChanges && (await hasPendingChanges(database))) return false;
      await deleteSyncedData(database);
      return true;
    });
    if (!hasDeletedData) return 'pendingChanges';

    updateRestAlert(database);
    await endSession();
    return null;
  });
}
