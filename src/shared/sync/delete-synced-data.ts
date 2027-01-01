import type { SQLiteDatabase } from 'expo-sqlite';

import { listSyncedTables } from './synced-tables';

/** Leaves the phone as before its first download. Call it inside a transaction. */
export async function deleteSyncedData(database: SQLiteDatabase) {
  const childrenFirst = listSyncedTables()
    .map(({ name }) => name)
    .reverse();
  for (const table of [...childrenFirst, 'outbox', 'recoveries']) {
    await database.runAsync(`DELETE FROM ${table}`);
  }
}
