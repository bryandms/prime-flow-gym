import { randomUUID } from 'expo-crypto';
import type { SQLiteDatabase } from 'expo-sqlite';

import { saveRoutineChange } from '@/entities/routine';

export async function saveRoutine(database: SQLiteDatabase, name: string) {
  const id = randomUUID();
  const createdAt = new Date().toISOString();
  await saveRoutineChange(database, {
    id,
    write: () =>
      database.runAsync(
        'INSERT INTO routines (id, name, created_at, updated_at) VALUES (?, ?, ?, ?)',
        [id, name, createdAt, createdAt],
      ),
  });
}
