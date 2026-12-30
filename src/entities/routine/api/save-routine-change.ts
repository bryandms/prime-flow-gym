import type { SQLiteDatabase, SQLiteRunResult } from 'expo-sqlite';

import { saveWithBackup } from '@/shared/sync';

type RoutineChange = { id: string; write: () => Promise<SQLiteRunResult> };

export async function saveRoutineChange(database: SQLiteDatabase, { id, write }: RoutineChange) {
  await saveWithBackup(database, async () => {
    const { changes } = await write();
    return changes === 0 ? [] : [{ table: 'routines', id }];
  });
}
