import type { SQLiteDatabase } from 'expo-sqlite';

import { runInTransaction } from '@/shared/database';

/** Makes the next visit to the routines download them again. */
export async function forgetRecovery(database: SQLiteDatabase) {
  await runInTransaction(database, () => database.runAsync('DELETE FROM recoveries'));
}
