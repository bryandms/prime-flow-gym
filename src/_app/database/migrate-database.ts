import type { SQLiteDatabase } from 'expo-sqlite';

const DATABASE_VERSION = 1;

export async function migrateDatabase(database: SQLiteDatabase) {
  const row = await database.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  const currentVersion = row?.user_version ?? 0;
  if (currentVersion >= DATABASE_VERSION) return;

  // SQLite cannot change the journal mode inside a transaction.
  await database.execAsync('PRAGMA journal_mode = WAL');

  // The tables and the version are saved together, so an interrupted launch can start over.
  await database.withTransactionAsync(() =>
    database.execAsync(`
      CREATE TABLE routines (
        id TEXT PRIMARY KEY NOT NULL,
        name TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      PRAGMA user_version = ${DATABASE_VERSION};
    `),
  );
}
