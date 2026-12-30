import type { SQLiteDatabase } from 'expo-sqlite';

import { runInTransaction } from '@/shared/database';

import { backUpChanges } from './back-up-changes';

type ChangedRow = { table: string; id: string };

/**
 * Saves the changes together with their outbox entries, so a saved change is always backed up.
 * `write` returns the rows it changed.
 */
export async function saveWithBackup(database: SQLiteDatabase, write: () => Promise<ChangedRow[]>) {
  await runInTransaction(database, async () => {
    const changedRows = await write();
    for (const { table, id } of changedRows) {
      await database.runAsync('INSERT INTO outbox (table_name, routine_id) VALUES (?, ?)', [
        table,
        id,
      ]);
    }
  });
  backUpChanges(database);
}
