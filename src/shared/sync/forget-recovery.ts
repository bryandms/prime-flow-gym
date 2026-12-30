import type { SQLiteDatabase } from 'expo-sqlite';

import { runInTransaction } from '@/shared/database';

import { cancelRequest } from './run-request';

/** Makes the app download everything again, without waiting for what the last session requested. */
export async function forgetRecovery(database: SQLiteDatabase) {
  cancelRequest(database);
  await runInTransaction(database, () => database.runAsync('DELETE FROM recoveries'));
}
