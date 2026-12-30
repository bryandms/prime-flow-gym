import type { SQLiteDatabase } from 'expo-sqlite';

import { discardSupabaseClient, getSupabaseClient } from '@/shared/auth';
import { runInTransaction } from '@/shared/database';

import { listSyncedTables, type SyncedTable } from './synced-tables';

const RECOVERY_TIME_LIMIT = 10_000;

const runningRecoveries = new WeakMap<SQLiteDatabase, Promise<void>>();

export async function isDataRecovered(database: SQLiteDatabase) {
  const recovery = await database.getFirstAsync('SELECT completed_at FROM recoveries');
  return recovery !== null;
}

/** Only one recovery runs at a time. A request made meanwhile waits for the same one. */
export function recoverData(database: SQLiteDatabase) {
  const runningRecovery = runningRecoveries.get(database);
  if (runningRecovery) return runningRecovery;

  const recovery = recoverMissingData(database).finally(() => runningRecoveries.delete(database));
  runningRecoveries.set(database, recovery);
  return recovery;
}

async function recoverMissingData(database: SQLiteDatabase) {
  if (await isDataRecovered(database)) return;

  const recoveredRows = await downloadWithTimeLimit();

  // Saved together: if the app closes before, the next launch downloads everything again.
  await runInTransaction(database, async () => {
    for (const table of listSyncedTables()) {
      await saveRecoveredRows(database, { table, rows: recoveredRows[table.name] });
    }
    await database.runAsync('INSERT INTO recoveries (completed_at) VALUES (?)', [
      new Date().toISOString(),
    ]);
  });
}

type RecoveredRows = { table: SyncedTable; rows: unknown[] };

async function saveRecoveredRows(database: SQLiteDatabase, { table, rows }: RecoveredRows) {
  const { name, columns } = table;
  const values = columns.map((column) => `value ->> '${column}'`);
  await database.runAsync(
    `INSERT INTO ${name} (${columns.join(', ')})
     SELECT ${values.join(', ')}
     FROM json_each(?)
     WHERE true
     ON CONFLICT (id) ${conflictRule(table)}`,
    [JSON.stringify(rows)],
  );
}

// Follows the rule of gym.push_changes_v2, so changes made on the phone meanwhile are kept.
// The server and the phone write dates differently, so they are not compared as text.
function conflictRule({ name, editableColumns }: SyncedTable) {
  if (!editableColumns) return 'DO NOTHING';

  const newValues = editableColumns.map((column) => `${column} = excluded.${column}`);
  return `DO UPDATE SET ${newValues.join(', ')}
    WHERE ${name}.deleted_at IS NULL AND (
      excluded.deleted_at IS NOT NULL
      OR julianday(excluded.updated_at) > julianday(${name}.updated_at)
    )`;
}

// Covers the session renewal too, which the library retries for about 30 seconds.
async function downloadWithTimeLimit() {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeLimit = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      // A retry would share the renewal that is still waiting.
      discardSupabaseClient();
      reject(new Error('The recovery took too long.'));
    }, RECOVERY_TIME_LIMIT);
  });
  try {
    return await Promise.race([downloadRows(), timeLimit]);
  } finally {
    clearTimeout(timer);
  }
}

async function downloadRows(): Promise<Record<string, unknown[]>> {
  const { data, error } = await getSupabaseClient().schema('gym').rpc('pull_changes');
  if (error) throw error;
  return data;
}
