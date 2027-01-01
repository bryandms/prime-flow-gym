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

/** The session ends last: if the app closes before, the user is still signed in and recovers the data. */
export async function signOut(database: SQLiteDatabase) {
  if (await hasPendingChanges(database)) await backUpChanges(database);
  // A download that ends later would bring the data back.
  await interruptTransfers(database, async () => {
    await runInTransaction(database, () => deleteSyncedData(database));
    updateRestAlert(database);
    await endSession();
  });
}
