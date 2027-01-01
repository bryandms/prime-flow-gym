import type { SQLiteDatabase } from 'expo-sqlite';

import { getSupabaseClient } from '@/shared/auth';
import { runInTransaction } from '@/shared/database';

import { recordDownload } from './download-count';
import { runRequest } from './run-request';
import { runTransfer } from './run-transfer';
import { listSyncedTables, type SyncedTable } from './synced-tables';

const DOWNLOAD_TIME_LIMIT = 10_000;

const runningDownloads = new WeakMap<SQLiteDatabase, Promise<void>>();

export async function isDataRecovered(database: SQLiteDatabase) {
  return (await findCursor(database)) !== null;
}

/** Downloads everything, only if the device has not done it since signing in. */
export async function recoverData(database: SQLiteDatabase) {
  if (!(await isDataRecovered(database))) await downloadChanges(database);
}

/** Only one download runs at a time. A request made meanwhile waits for the same one. */
export function downloadChanges(database: SQLiteDatabase) {
  const runningDownload = findRunningDownload(database);
  if (runningDownload) return runningDownload;

  const download = runTransfer(database, () => downloadNewChanges(database)).finally(() =>
    runningDownloads.delete(database),
  );
  runningDownloads.set(database, download);
  return download;
}

export function findRunningDownload(database: SQLiteDatabase) {
  return runningDownloads.get(database);
}

async function downloadNewChanges(database: SQLiteDatabase) {
  const previousCursor = await findCursor(database);
  const isFirstDownload = previousCursor === null;
  const { cursor, ...rows } = await runRequest(database, {
    send: () => requestChanges(previousCursor ?? 0),
    timeLimit: DOWNLOAD_TIME_LIMIT,
  });
  const hasChanges = Object.values(rows).some((tableRows) => tableRows.length > 0);
  if (!hasChanges && !isFirstDownload) return;

  // Saved together: if the app closes before, the next download brings the same changes again.
  await runInTransaction(database, async () => {
    for (const table of listSyncedTables()) {
      await deleteReplacedRows(database, { table, downloadedRows: rows });
      await saveRows(database, { table, rows: rows[table.name] });
    }
    // A pending change can lose on the server against the row that just arrived, so the next download
    // has to bring it again.
    const hasPendingRows = await hasPendingChanges(database, rows);
    await saveCursor(database, {
      cursor: hasPendingRows ? (previousCursor ?? 0) : cursor,
      isFirstDownload,
    });
  });
  recordDownload(database);
}

/** The number of the last change this device downloaded, or null if it never downloaded anything. */
async function findCursor(database: SQLiteDatabase) {
  const recovery = await database.getFirstAsync<{ cursor: number }>(
    'SELECT last_server_seq AS cursor FROM recoveries',
  );
  return recovery && recovery.cursor;
}

/** Whether any of these rows has a change on the phone that is not uploaded yet. */
async function hasPendingChanges(database: SQLiteDatabase, rows: Record<string, unknown[]>) {
  for (const { name } of listSyncedTables()) {
    const pendingChange = await database.getFirstAsync(
      `SELECT 1 FROM outbox
       WHERE table_name = ? AND row_id IN (SELECT value ->> 'id' FROM json_each(?))`,
      [name, JSON.stringify(rows[name])],
    );
    if (pendingChange) return true;
  }
  return false;
}

type SavedCursor = { cursor: number; isFirstDownload: boolean };

function saveCursor(database: SQLiteDatabase, { cursor, isFirstDownload }: SavedCursor) {
  if (!isFirstDownload) {
    return database.runAsync('UPDATE recoveries SET last_server_seq = ?', [cursor]);
  }
  return database.runAsync('INSERT INTO recoveries (completed_at, last_server_seq) VALUES (?, ?)', [
    new Date().toISOString(),
    cursor,
  ]);
}

type ReplacedRows = { table: SyncedTable; downloadedRows: Record<string, unknown[]> };

async function deleteReplacedRows(
  database: SQLiteDatabase,
  { table: { name, replacedWithParent }, downloadedRows }: ReplacedRows,
) {
  if (!replacedWithParent) return;

  const { table: parentTable, column } = replacedWithParent;
  await database.runAsync(
    `DELETE FROM ${name} WHERE ${column} IN (SELECT value ->> 'id' FROM json_each(?))`,
    [JSON.stringify(downloadedRows[parentTable])],
  );
}

type DownloadedRows = { table: SyncedTable; rows: unknown[] };

async function saveRows(database: SQLiteDatabase, { table, rows }: DownloadedRows) {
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

// A deletion always wins. Otherwise, a change made on the phone and not uploaded yet follows the rule
// of gym.push_changes_v11, and without one the server is right even if its date is older: that is how
// it corrects a phone whose clock was ahead.
// The server and the phone write dates differently, so they are not compared as text.
function conflictRule({ name, columns, editableColumns, serverWins }: SyncedTable) {
  if (serverWins) {
    return `DO UPDATE SET ${listNewValues(columns)} WHERE ${serverWinsCondition(name)[serverWins]}`;
  }
  if (!editableColumns) return 'DO NOTHING';

  const isNewest = `(
      julianday(excluded.updated_at) > julianday(${name}.updated_at)
      OR ${isUploaded(name)}
    )`;
  const condition = editableColumns.includes('deleted_at')
    ? `${name}.deleted_at IS NULL AND (excluded.deleted_at IS NOT NULL OR ${isNewest})`
    : isNewest;
  return `DO UPDATE SET ${listNewValues(editableColumns)} WHERE ${condition}`;
}

function serverWinsCondition(name: string) {
  return {
    always: 'true',
    unlessDeleted: `${name}.deleted_at IS NULL`,
    unlessCorrected: `(
      ${name}.corrected_at IS NULL
      OR julianday(excluded.corrected_at) > julianday(${name}.corrected_at)
      OR ${isUploaded(name)}
    )`,
  };
}

/** SQL that is true when the phone has no change of the row to upload. */
function isUploaded(name: string) {
  return `NOT EXISTS (SELECT 1 FROM outbox WHERE table_name = '${name}' AND row_id = ${name}.id)`;
}

function listNewValues(columns: string[]) {
  return columns.map((column) => `${column} = excluded.${column}`).join(', ');
}

type Reply = { cursor: number } & Record<string, unknown[]>;

async function requestChanges(previousCursor: number): Promise<Reply> {
  const { data, error } = await getSupabaseClient()
    .schema('gym')
    .rpc('pull_changes_v10', { previous_cursor: previousCursor });
  if (error) throw error;
  return data;
}
