import type { SQLiteDatabase } from 'expo-sqlite';

import { getSupabaseClient } from '@/shared/auth';
import { runInTransaction } from '@/shared/database';

import { getBackup, recordBackupResult, type Backup } from './backup';
import { runRequest } from './run-request';
import { runTransfer } from './run-transfer';
import { listSyncedTables, type SyncedTable } from './synced-tables';

// Uploads wait for the download, so without a limit two session renewals in a row could make the
// app miss the moment when the connection returns.
const UPLOAD_TIME_LIMIT = 15_000;

type Row = Record<string, string | number | boolean | null>;
type Changes = Record<string, Row[]>;

/**
 * Only one backup runs at a time. A request made meanwhile repeats it when it ends, and waits for the
 * same one. It never fails: the changes that could not be uploaded stay pending.
 */
export function backUpChanges(database: SQLiteDatabase) {
  const backup = getBackup(database);
  backup.isRequested = true;
  backup.running ??= runRequestedBackups(database, backup);
  return backup.running;
}

async function runRequestedBackups(database: SQLiteDatabase, backup: Backup) {
  while (backup.isRequested) {
    backup.isRequested = false;
    const hasSucceeded = await runTransfer(database, () => backUpPendingChanges(database));
    recordBackupResult(backup, !hasSucceeded);
  }
  // Right after the last check, so no request is lost in between.
  backup.running = undefined;
}

async function backUpPendingChanges(database: SQLiteDatabase) {
  try {
    const pending = await readPendingChanges(database);
    if (!pending) return true;

    await runRequest(database, {
      send: () => uploadChanges(pending.changes),
      timeLimit: UPLOAD_TIME_LIMIT,
    });
    await removeEntriesUntil(database, pending.lastEntryId);
    return true;
  } catch {
    // The entries stay in the outbox, so the next backup includes them.
    return false;
  }
}

// In a transaction of its own, so it never reads a change that is still being saved.
function readPendingChanges(database: SQLiteDatabase) {
  return runInTransaction(database, async () => {
    const lastEntry = await database.getFirstAsync<{ id: number }>(
      'SELECT id FROM outbox ORDER BY id DESC LIMIT 1',
    );
    if (!lastEntry) return null;

    const changes: Changes = {};
    for (const table of listSyncedTables()) {
      changes[table.name] = await listPendingRows(database, table);
    }
    return { changes, lastEntryId: lastEntry.id };
  });
}

async function listPendingRows(
  database: SQLiteDatabase,
  { name, columns, booleanColumns = [] }: SyncedTable,
) {
  const selectedColumns = columns.map((column) => `${name}.${column} AS ${column}`).join(', ');
  const rows = await database.getAllAsync<Row>(
    `SELECT ${selectedColumns}
     FROM outbox
     JOIN ${name} ON ${name}.id = outbox.row_id
     WHERE outbox.table_name = ?
     GROUP BY ${name}.id
     ORDER BY max(outbox.id)`,
    [name],
  );
  return rows.map((row) => withBooleans(row, booleanColumns));
}

function withBooleans(row: Row, booleanColumns: string[]) {
  const booleans = booleanColumns.map((column) => [column, row[column] === 1]);
  return { ...row, ...Object.fromEntries(booleans) };
}

async function uploadChanges(changes: Changes) {
  // With the time of the phone, the server finds out whether its clock is ahead and corrects the dates.
  const { error } = await getSupabaseClient()
    .schema('gym')
    .rpc('push_changes_v12', { changes, phone_time: new Date().toISOString() });
  if (error) throw error;
}

// Changes made during the upload have later entries, so they stay pending.
async function removeEntriesUntil(database: SQLiteDatabase, lastEntryId: number) {
  await runInTransaction(database, () =>
    database.runAsync('DELETE FROM outbox WHERE id <= ?', [lastEntryId]),
  );
}
