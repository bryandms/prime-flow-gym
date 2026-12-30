import type { SQLiteDatabase, SQLiteRunResult } from 'expo-sqlite';

import { runInTransaction } from '@/shared/database';

import { backUpRoutines } from './back-up-routines';

type RoutineChange = { id: string; write: () => Promise<SQLiteRunResult> };

/** Saves the change together with its outbox entry, so a saved change is always backed up. */
export async function saveRoutineChange(database: SQLiteDatabase, { id, write }: RoutineChange) {
  await runInTransaction(database, async () => {
    const { changes } = await write();
    if (changes === 0) return;

    await database.runAsync('INSERT INTO outbox (routine_id) VALUES (?)', [id]);
  });
  backUpRoutines(database);
}
