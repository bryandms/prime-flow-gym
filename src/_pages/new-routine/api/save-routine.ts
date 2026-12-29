import { randomUUID } from 'expo-crypto';
import type { SQLiteDatabase } from 'expo-sqlite';

export async function saveRoutine(database: SQLiteDatabase, name: string) {
  const createdAt = new Date().toISOString();
  await database.runAsync(
    'INSERT INTO routines (id, name, created_at, updated_at) VALUES (?, ?, ?, ?)',
    [randomUUID(), name, createdAt, createdAt],
  );
}
