import type { SQLiteDatabase } from 'expo-sqlite';

const DATABASE_VERSION = 3;

export async function migrateDatabase(database: SQLiteDatabase) {
  const row = await database.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  const currentVersion = row?.user_version ?? 0;
  if (currentVersion >= DATABASE_VERSION) return;

  // SQLite cannot change the journal mode inside a transaction.
  await database.execAsync('PRAGMA journal_mode = WAL');

  // The tables and the version are saved together, so an interrupted launch can start over.
  await database.withTransactionAsync(async () => {
    if (currentVersion < 1) await createRoutines(database);
    if (currentVersion < 2) await addBackupMark(database);
    if (currentVersion < 3) await createRecoveries(database);
    await database.execAsync(`PRAGMA user_version = ${DATABASE_VERSION}`);
  });
}

function createRoutines(database: SQLiteDatabase) {
  return database.execAsync(`
    CREATE TABLE routines (
      id TEXT PRIMARY KEY NOT NULL,
      name TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )
  `);
}

function addBackupMark(database: SQLiteDatabase) {
  return database.execAsync(
    'ALTER TABLE routines ADD COLUMN is_backed_up INTEGER NOT NULL DEFAULT 0',
  );
}

function createRecoveries(database: SQLiteDatabase) {
  return database.execAsync('CREATE TABLE recoveries (completed_at TEXT NOT NULL)');
}
