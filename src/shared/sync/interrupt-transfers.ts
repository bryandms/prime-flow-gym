import type { SQLiteDatabase } from 'expo-sqlite';

import { cancelRequest } from './run-request';
import { runTransfer } from './run-transfer';

/**
 * Runs the task while nothing is being downloaded or uploaded. It ignores the reply that is still
 * waiting, and the transfers asked for meanwhile start when the task ends.
 */
export function interruptTransfers<Result>(database: SQLiteDatabase, task: () => Promise<Result>) {
  cancelRequest(database);
  return runTransfer(database, task);
}
