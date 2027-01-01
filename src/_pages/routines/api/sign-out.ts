import type { SQLiteDatabase } from 'expo-sqlite';

import { findWorkoutInProgress, updateRestAlert } from '@/entities/workout';
import { endSession } from '@/shared/auth';
import { runInTransaction } from '@/shared/database';
import {
  backUpChanges,
  deleteSyncedData,
  forgetBackupFailure,
  hasPendingChanges,
  interruptTransfers,
} from '@/shared/sync';

export type SignOutObstacle = 'workoutInProgress' | 'pendingChanges';

type SignOutOptions = { losesPendingChanges: boolean; isOffline: boolean };

/**
 * Deletes the data of the phone and ends its session, or returns what prevents it and changes nothing.
 * The session ends last: if the app closes before, the user is still signed in and recovers the data.
 */
export async function signOut(
  database: SQLiteDatabase,
  { losesPendingChanges, isOffline }: SignOutOptions,
): Promise<SignOutObstacle | null> {
  if (!losesPendingChanges && (await hasPendingChanges(database))) {
    // With an expired session, the upload would take a long time to fail.
    if (isOffline) return 'pendingChanges';
    await backUpChanges(database);
  }

  // A download that ends later would bring the data back.
  return interruptTransfers(database, async () => {
    // Checked in the same transaction, so nothing can be saved in between.
    const obstacle = await runInTransaction(database, async () => {
      // It is only on this phone until it is finished.
      if (await findWorkoutInProgress(database)) return 'workoutInProgress';
      if (!losesPendingChanges && (await hasPendingChanges(database))) return 'pendingChanges';
      await deleteSyncedData(database);
      return null;
    });
    if (obstacle) return obstacle;

    forgetBackupFailure(database);
    updateRestAlert(database);
    await endSession();
    return null;
  });
}
