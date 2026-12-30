import type { SQLiteDatabase, SQLiteRunResult } from 'expo-sqlite';

import { runInTransaction } from '@/shared/database';

import { backUpRoutines } from './back-up-routines';

type RoutineChange = { id: string; write: () => Promise<SQLiteRunResult> };

/** Saves the change together with its outbox entry, so a saved change is never left out of the backup. */
export async function saveRoutineChange(database: SQLiteDatabase, { id, write }: RoutineChange) {
  await runInTransaction(database, async () => {
    await write();
    await database.runAsync('INSERT INTO outbox (routine_id) VALUES (?)', [id]);
  });
  backUpRoutines(database);
}
